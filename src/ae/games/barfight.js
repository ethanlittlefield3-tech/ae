// ---------- BAR FIGHT: a saloon, a bar full of bottles, a room full of chairs. Last one standing wins. ----------
// Seen from the swinging doors, three-quarters down. Stick: move. Button 1: PUNCH (holding something: SMASH it over a head).
// Button 2: GRAB a chair off the floor or a bottle off the bar (holding something: THROW it). Knocked out? You join the
// crowd at the door: steer a crosshair and lob bottles into the fight. Three rounds. No physics engine: everyone is a circle.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { P, Gp, bake } from '../chars.js';
import { rng } from '../rng.js';

const PI = Math.PI, RAD = 0.42, HP = 150;
// the room: x left/right, z toward the camera. The bar runs along the back wall, the piano sits in the back right corner.
const X0 = -8.4, X1 = 8.4, Z0 = -3.95, Z1 = 3.5, BAR = { x0: -7.6, x1: 5.0, z0: -5.7, z1: -4.3, top: 1.08 }, PIANO = { x0: 6.0, x1: 8.9, z0: -5.7, z1: -3.3 };
const TABLES = [[-5.0, -1.4], [4.0, -1.3], [-2.2, 1.7], [2.4, 1.9]], TR = 0.72;
const SLOTS = [-6.6, -4.8, -3.0, -1.2, 0.6, 2.4, 4.2]; // where bottles stand on the bar
const DMG = { punch: 12, smash: 26, swing: 30, bottle: 20, chair: 34, heckle: 12, fall: 22 };
const SAY = {
  start: ['THE PIANO STOPPED', 'SOMEBODY SPILLED SOMEBODY\'S DRINK', 'WHO CALLED MY HORSE UGLY', 'THIS TOWN AIN\'T BIG ENOUGH'],
  chair: (a, b) => [`${a} CHAIRED ${b}`, `${a} PUT A CHAIR THROUGH ${b}`, `${b} ATE A CHAIR`, `${a} REARRANGED THE FURNITURE ON ${b}`],
  bottle: (a, b) => [`${a} BOTTLED ${b}`, `${b} GOT A WHISKEY FACIAL`, `${a} SERVED ${b} ONE, FAST`],
  punch: (a, b) => [`${a} SOCKED ${b}`, `${a} SERVED ${b} A KNUCKLE SANDWICH`, `${b} TOOK ONE ON THE CHIN`],
  ko: n => [`${n} IS DOWN`, `${n} IS TAKING A NAP`, `GOODNIGHT ${n}`, `${n} JOINED THE FLOOR`],
  heckle: (a, b) => [`THE CROWD BOTTLED ${b}`, `${a} THREW ONE FROM THE DOOR`],
  fall: n => [`A CHAIR FELL ON ${n}`, `THE BALCONY DROPPED ONE ON ${n}`],
};
const pickOf = a => a[Math.floor(Math.random() * a.length)];
const angDiff = (a, b) => { const d = a - b; return Math.atan2(Math.sin(d), Math.cos(d)); };

export default {
  id: 'barfight', title: 'BAR FIGHT', color: '#E8A04A', phoneBg: '#170D07', music: 'prophunt', musicVol: 0.4,
  tagline: 'Chairs. Bottles. One saloon. Last one standing.',
  tags: ['Brawl', 'Everyone for themselves', '3 rounds'],
  story: 'Somebody spilled somebody\'s whiskey and the piano player already ducked. Every chair in this saloon is a weapon and the bartender keeps putting bottles out. The last one still on their feet drinks for free.',
  how: ['Move with the stick. PUNCH the friend in front of you.', 'GRAB picks up a chair off the floor, or a bottle off the bar. Then THROW it, or SMASH it over a head.', 'Chairs hit hardest. Bottles are quick. The bartender keeps restocking.', 'Knocked out? Join the crowd at the door and lob bottles in. Last one standing wins the round. Three rounds.'],
  phone: 'Stick: move.\nPUNCH (holding something: SMASH).\nGRAB a chair or a bottle (holding one: THROW).',
  drinks: 'The first one knocked out each round drinks 1. Whoever wins the most rounds hands out 2.',
  wins: 'Most rounds won wins.',

  create(ctx) {
    const { players, hud } = ctx, n = players.length, ROUNDS = Math.max(1, ctx.opt('bfrounds', 3)), LIMIT = Math.max(10, ctx.opt('bfround', 75)), L = ctx.quality.L();
    const rnd = rng(ctx.opt('seed', (Math.random() * 1e9) | 0));
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x120a05);
    const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.5, 80);
    scene.add(new THREE.HemisphereLight(0xffd9a8, 0x3a2414, 1.55));
    const sun = new THREE.DirectionalLight(0xffc98a, 1.25); sun.position.set(-6, 16, 7); sun.castShadow = L.sh; sun.shadow.mapSize.set(L.map, L.map);
    Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 10, bottom: -10, near: 1, far: 50 }); sun.shadow.bias = -0.0008; scene.add(sun);
    const own = [], keep = o => { own.push(o); return o; }; let dead = false;
    ctx.canvas.style.filter = 'sepia(.18) saturate(1.1) contrast(1.05)';
    if (!ctx.test) for (const [nm, f] of [['bf-glass', 'kenney-impact/impactGlass_heavy_002.ogg'], ['bf-glass2', 'kenney-impact/impactGlass_medium_001.ogg'], ['bf-wood', 'kenney-impact/impactWood_heavy_001.ogg'], ['bf-punch', 'kenney-impact/impactPunch_medium_002.ogg'], ['bf-punch2', 'kenney-impact/impactPunch_heavy_001.ogg'], ['bf-bell', 'kenney-impact/impactBell_heavy_000.ogg'], ['bf-win', 'kenney-jingles/jingles_PIZZI04.ogg']]) ctx.sound(nm, f);
    const snd = (nm, alt, v = 0.8) => ctx.sfx(ctx.hasSound(nm) ? nm : alt, v);

    // ----- the saloon: oak floor, plank walls (one textured mesh), everything else baked into one mesh -----
    {
      // floorboards: long planks, staggered joints, a few dark knots and spills
      const fc = document.createElement('canvas'); fc.width = 512; fc.height = 512; const f = fc.getContext('2d');
      for (let r = 0; r < 16; r++) { let x0 = -Math.random() * 200; while (x0 < 512) { const w = 160 + Math.random() * 180, g = 0.8 + Math.random() * 0.2; f.fillStyle = `rgb(${150 * g | 0},${96 * g | 0},${55 * g | 0})`; f.fillRect(x0, r * 32, w, 32); for (let k = 0; k < 5; k++) { f.fillStyle = 'rgba(70,38,16,.18)'; f.fillRect(x0, r * 32 + 4 + Math.random() * 24, w, 1 + Math.random() * 1.5); } f.fillStyle = '#3a200d'; f.fillRect(x0, r * 32, 2, 32); x0 += w; } f.fillStyle = '#3a200d'; f.fillRect(0, r * 32, 512, 2); }
      for (let k = 0; k < 10; k++) { f.fillStyle = 'rgba(60,30,10,.22)'; f.beginPath(); f.ellipse(Math.random() * 512, Math.random() * 512, 10 + Math.random() * 26, 6 + Math.random() * 14, Math.random() * 3, 0, PI * 2); f.fill(); }
      const ft = keep(new THREE.CanvasTexture(fc)); ft.wrapS = ft.wrapT = THREE.RepeatWrapping; ft.repeat.set(3, 2.2); ft.colorSpace = THREE.SRGBColorSpace; ft.anisotropy = 4;
      const floor = new THREE.Mesh(keep(new THREE.PlaneGeometry(22, 16)), keep(new THREE.MeshStandardMaterial({ map: ft, roughness: 0.85 }))); floor.rotation.x = -PI / 2; floor.position.set(0, 0, 0.5); floor.receiveShadow = true; scene.add(floor);
      const c = document.createElement('canvas'); c.width = 256; c.height = 256; const x = c.getContext('2d');
      for (let i = 0; i < 8; i++) { const g = 0.75 + Math.random() * 0.25; x.fillStyle = `rgb(${110 * g | 0},${66 * g | 0},${36 * g | 0})`; x.fillRect(i * 32, 0, 32, 256); x.fillStyle = '#2a170b'; x.fillRect(i * 32, 0, 3, 256); for (let k = 0; k < 14; k++) { x.fillStyle = 'rgba(40,20,8,.25)'; x.fillRect(i * 32 + 4 + Math.random() * 24, Math.random() * 256, 1 + Math.random() * 2, 20 + Math.random() * 60); } }
      const tx = keep(new THREE.CanvasTexture(c)); tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.repeat.set(6, 1.4); tx.colorSpace = THREE.SRGBColorSpace;
      const back = new THREE.PlaneGeometry(20, 6); back.translate(0, 3, -6.2);
      const left = new THREE.PlaneGeometry(14, 6); left.rotateY(PI / 2); left.translate(-9.8, 3, -0.5);
      const right = new THREE.PlaneGeometry(14, 6); right.rotateY(-PI / 2); right.translate(9.8, 3, -0.5);
      const walls = new THREE.Mesh(keep(mergeGeometries([back, left, right])), keep(new THREE.MeshStandardMaterial({ map: tx, roughness: 0.95 }))); walls.receiveShadow = true; scene.add(walls); [back, left, right].forEach(g => g.dispose());

      const room = new THREE.Group(), W = 0x6b3e1e, D = 0x3d2210, BRASS = 0xc9a24a;
      // the bar: a long counter with a brass foot rail, a mirror and shelves of bottles behind it
      room.add(P(new THREE.BoxGeometry(BAR.x1 - BAR.x0, 1.0, 1.2), W, [(BAR.x0 + BAR.x1) / 2, 0.5, -4.95]), P(new THREE.BoxGeometry(BAR.x1 - BAR.x0 + 0.2, 0.09, 1.4), D, [(BAR.x0 + BAR.x1) / 2, 1.04, -4.95]));
      for (let i = 0; i < 9; i++) room.add(P(new THREE.BoxGeometry(0.08, 0.8, 0.04), D, [BAR.x0 + 0.6 + i * 1.5, 0.5, -4.33]));
      room.add(P(new THREE.CylinderGeometry(0.04, 0.04, BAR.x1 - BAR.x0, 8), BRASS, [(BAR.x0 + BAR.x1) / 2, 0.22, -4.18], { r: [0, 0, PI / 2] }));
      room.add(P(new THREE.BoxGeometry(9, 2.2, 0.05), 0x9fb7bf, [-1.3, 3.2, -6.15]), P(new THREE.BoxGeometry(9.4, 2.6, 0.04), D, [-1.3, 3.2, -6.18]));
      const bc = [0x2f7a3a, 0x7a3e16, 0xb5c9c0, 0x8a1f1f, 0xd9a03a];
      for (const sy of [1.55, 2.15]) { room.add(P(new THREE.BoxGeometry(12.4, 0.06, 0.4), D, [-1.3, sy, -6.0])); for (let i = 0; i < 26; i++) { const bx = -7.2 + i * 0.47 + rnd() * 0.1, col = bc[(i * 7 + (sy > 2 ? 3 : 0)) % bc.length], h = 0.26 + rnd() * 0.14; room.add(P(new THREE.CylinderGeometry(0.06, 0.07, h, 7), col, [bx, sy + 0.03 + h / 2, -5.98]), P(new THREE.CylinderGeometry(0.025, 0.03, 0.1, 6), col, [bx, sy + 0.08 + h, -5.98])); } }
      // the sign over the mirror, and the piano in the corner
      room.add(P(new THREE.BoxGeometry(5.4, 0.9, 0.12), 0x2a170b, [-1.3, 5.0, -6.1]));
      room.add(P(new THREE.BoxGeometry(2.6, 1.45, 1.5), 0x2d160a, [7.45, 0.75, -4.75]), P(new THREE.BoxGeometry(2.4, 0.08, 0.5), 0xefe8d6, [7.45, 0.95, -3.85]), P(new THREE.BoxGeometry(2.6, 0.12, 0.6), 0x2d160a, [7.45, 0.85, -3.8]));
      for (let i = 0; i < 12; i++) room.add(P(new THREE.BoxGeometry(0.06, 0.04, 0.28), 0x111111, [6.4 + i * 0.19, 1.0, -3.93]));
      // tables (round, one leg), a lamp over each, spittoons and a wanted poster or two
      for (const [tx2, tz] of TABLES) { room.add(P(new THREE.CylinderGeometry(TR, TR, 0.08, 16), W, [tx2, 0.78, tz]), P(new THREE.CylinderGeometry(0.08, 0.1, 0.76, 8), D, [tx2, 0.38, tz]), P(new THREE.CylinderGeometry(0.4, 0.45, 0.05, 12), D, [tx2, 0.03, tz]), P(new THREE.BoxGeometry(0.3, 0.02, 0.4), 0xf2ead2, [tx2 + 0.15, 0.83, tz], { r: [0, 0.4, 0] }), P(new THREE.CylinderGeometry(0.05, 0.05, 0.12, 7), 0xd9a03a, [tx2 - 0.25, 0.88, tz + 0.1])); }
      for (const [sx, sz] of [[-8.6, 4.6], [-8.6, -3.3], [8.6, 4.6]]) room.add(P(new THREE.CylinderGeometry(0.2, 0.16, 0.32, 12), BRASS, [sx, 0.16, sz]));
      for (const [px, pz, ry] of [[-9.75, 1.5, PI / 2], [9.75, 2.5, -PI / 2], [9.75, 0.4, -PI / 2]]) room.add(P(new THREE.BoxGeometry(0.9, 1.2, 0.03), 0xe9d6a8, [px, 2.6, pz], { r: [0, ry, 0] }));
      // the swinging doors on the left wall, daylight through them
      room.add(P(new THREE.BoxGeometry(0.04, 3.0, 2.6), 0xffe9b0, [-9.77, 1.7, -1.9]));
      for (const dz of [-2.55, -1.25]) room.add(P(new THREE.BoxGeometry(0.08, 1.1, 1.2), W, [-9.7, 1.4, dz]));
      // beams across the ceiling and the posts that hold them
      for (const bx of [-8.6, 8.6]) for (const bz of [-5.8, 5.3]) room.add(P(new THREE.BoxGeometry(0.3, 6, 0.3), D, [bx, 3, bz]));
      bake(room, [], { shadows: true }); room.children.forEach(m => { m.receiveShadow = true; }); scene.add(room);
      // the SALOON letters are a texture on the sign
      const sc = document.createElement('canvas'); sc.width = 512; sc.height = 96; const sx = sc.getContext('2d'); sx.fillStyle = '#2a170b'; sx.fillRect(0, 0, 512, 96); sx.font = '800 70px Oxanium, Georgia, serif'; sx.textAlign = 'center'; sx.fillStyle = '#f2c46a'; sx.strokeStyle = '#120a05'; sx.lineWidth = 8; sx.strokeText('SALOON', 256, 74); sx.fillText('SALOON', 256, 74);
      const st = keep(new THREE.CanvasTexture(sc)); st.colorSpace = THREE.SRGBColorSpace; const sign = new THREE.Mesh(keep(new THREE.PlaneGeometry(5.2, 0.85)), keep(new THREE.MeshBasicMaterial({ map: st }))); sign.position.set(-1.3, 5.0, -6.03); scene.add(sign);
    }
    // the lamps over the tables (out of the picture): a soft glow on the floor each, no real lights
    const poolM = keep(new THREE.MeshBasicMaterial({ color: 0xffb04a, transparent: true, opacity: 0.12, depthWrite: false, blending: THREE.AdditiveBlending }));
    const lamps = new THREE.Group(); for (const [x, z] of TABLES) { const p = new THREE.Mesh(keep(new THREE.CircleGeometry(2.4, 24)), poolM); p.rotation.x = -PI / 2; p.position.set(x, 0.02, z); lamps.add(p); } scene.add(lamps);

    // ----- the bartender and the piano player: one baked mesh each -----
    const tender = new THREE.Group(); {
      const b = Gp(P(new THREE.CylinderGeometry(0.32, 0.36, 0.9, 10), 0xf2efe6, [0, 1.25, 0]), P(new THREE.CylinderGeometry(0.33, 0.37, 0.5, 10), 0x2a2a2a, [0, 1.25, 0.005], { s: [1.02, 1, 0.9] }), P(new THREE.SphereGeometry(0.27, 12, 10), 0xe8b48a, [0, 1.95, 0]), P(new THREE.BoxGeometry(0.34, 0.06, 0.08), 0x2a170b, [0, 1.88, 0.25]), P(new THREE.SphereGeometry(0.04, 6, 5), 0x111111, [-0.09, 2.0, 0.24]), P(new THREE.SphereGeometry(0.04, 6, 5), 0x111111, [0.09, 2.0, 0.24]), P(new THREE.BoxGeometry(0.12, 0.05, 0.05), 0x8a1f1f, [0, 1.68, 0.29]), P(new THREE.CylinderGeometry(0.3, 0.3, 0.04, 12), 0x2a2a2a, [0, 2.17, 0]), P(new THREE.CylinderGeometry(0.2, 0.22, 0.1, 12), 0x2a2a2a, [0, 2.22, 0]));
      tender.add(bake(b, [], { shadows: false })); tender.position.set(0, 0, -5.4); scene.add(tender);
    }
    const pianist = new THREE.Group(); {
      const b = Gp(P(new THREE.CylinderGeometry(0.28, 0.3, 0.7, 10), 0x5a2a6a, [0, 0.95, 0]), P(new THREE.SphereGeometry(0.25, 12, 10), 0xe8b48a, [0, 1.52, 0]), P(new THREE.CylinderGeometry(0.32, 0.32, 0.03, 12), 0x1b1b1b, [0, 1.72, 0]), P(new THREE.CylinderGeometry(0.19, 0.21, 0.16, 12), 0x1b1b1b, [0, 1.8, 0]), P(new THREE.BoxGeometry(0.5, 0.5, 0.5), 0x2d160a, [0, 0.25, 0]));
      pianist.add(bake(b, [], { shadows: false })); pianist.position.set(7.4, 0, -2.9); pianist.rotation.y = PI; scene.add(pianist);
    }

    // ----- chairs and bottles: one instanced mesh each, plus one for the splinters and the glass -----
    const chairG = (() => { const parts = [new THREE.BoxGeometry(0.52, 0.06, 0.5).translate(0, 0.46, 0), new THREE.BoxGeometry(0.5, 0.48, 0.05).translate(0, 0.74, -0.23)]; for (const [x, z] of [[-0.22, -0.21], [0.22, -0.21], [-0.22, 0.21], [0.22, 0.21]]) parts.push(new THREE.BoxGeometry(0.06, 0.46, 0.06).translate(x, 0.23, z)); for (const y of [0.62, 0.86]) parts.push(new THREE.BoxGeometry(0.5, 0.05, 0.07).translate(0, y, -0.23)); const g = mergeGeometries(parts); parts.forEach(p => p.dispose()); return keep(g); })();
    const bottleG = (() => { const a = new THREE.CylinderGeometry(0.075, 0.08, 0.3, 8).translate(0, 0.15, 0), b = new THREE.CylinderGeometry(0.03, 0.04, 0.14, 6).translate(0, 0.37, 0), c = new THREE.CylinderGeometry(0.04, 0.075, 0.06, 8).translate(0, 0.33, 0); const g = mergeGeometries([a, b, c]); [a, b, c].forEach(p => p.dispose()); return keep(g); })();
    const NCH = 14, NBT = 24, NBIT = 140;
    const chairIM = new THREE.InstancedMesh(chairG, keep(new THREE.MeshStandardMaterial({ color: 0x8a5228, roughness: 0.8 })), NCH); chairIM.castShadow = L.sh; chairIM.frustumCulled = false; scene.add(chairIM);
    const bottleIM = new THREE.InstancedMesh(bottleG, keep(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.18, metalness: 0.1 })), NBT); bottleIM.castShadow = L.sh; bottleIM.frustumCulled = false; scene.add(bottleIM);
    const bitIM = new THREE.InstancedMesh(keep(new THREE.BoxGeometry(0.1, 0.035, 0.1)), keep(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 })), NBIT); bitIM.frustumCulled = false; scene.add(bitIM);
    const BOTTLE_COLS = [0x3a9a4a, 0x9a4e1c, 0xcfe3da, 0xb02a2a, 0xe0aa40].map(c => new THREE.Color(c)), WOOD = new THREE.Color(0x8a5228), _c = new THREE.Color();
    for (let i = 0; i < NBT; i++) bottleIM.setColorAt(i, BOTTLE_COLS[i % BOTTLE_COLS.length]);
    for (let i = 0; i < NBIT; i++) bitIM.setColorAt(i, WOOD);
    const items = [...Array(NCH)].map((_, i) => ({ k: 'chair', i, st: 'gone' })).concat([...Array(NBT)].map((_, i) => ({ k: 'bottle', i, st: 'gone' })));
    const chairs = items.filter(it => it.k === 'chair'), bottles = items.filter(it => it.k === 'bottle');
    const bits = [...Array(NBIT)].map(() => ({ life: 0 })); let bitI = 0;
    function burst(x, y, z, glass, col, nb = 14) {
      for (let k = 0; k < nb; k++) { const b = bits[bitI = (bitI + 1) % NBIT], a = Math.random() * PI * 2, s = 1.5 + Math.random() * 3.5; Object.assign(b, { x, y, z, vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: 2 + Math.random() * 4, r: Math.random() * 6, life: 0.9 + Math.random() * 0.8, sc: glass ? 0.5 + Math.random() * 0.6 : 0.8 + Math.random() * 1.4 }); bitIM.setColorAt(bitI, glass ? _c.copy(col || BOTTLE_COLS[0]).lerp(new THREE.Color(0xffffff), 0.3) : WOOD); }
      bitIM.instanceColor.needsUpdate = true;
    }
    const placeChair = (it, x, z, h) => Object.assign(it, { st: 'rest', x, y: 0, z, h, vx: 0, vy: 0, vz: 0, by: null, spin: 0, tilt: 0, slot: -1 });
    const freeBottle = () => bottles.find(b => b.st === 'gone');

    // ----- the brawlers -----
    const ringG = keep(new THREE.RingGeometry(0.44, 0.58, 24)), aimG = keep(new THREE.RingGeometry(0.55, 0.75, 24));
    const F = players.map((seat, i) => {
      const ch = ctx.makeChar(seat.spec, { shadows: L.sh && 'lite' }); ch.root.scale.setScalar(1.12);
      const tag = ctx.nameTag(seat.name, ctx.color(seat), { scale: 1.7 }); tag.position.y = ch.height + 0.45; ch.root.add(tag);
      const ring = new THREE.Mesh(ringG, keep(new THREE.MeshBasicMaterial({ color: ctx.color(seat), transparent: true, opacity: 0.85, depthWrite: false }))); ring.rotation.x = -PI / 2; ring.position.y = 0.04; ch.root.add(ring);
      const aim = new THREE.Mesh(aimG, keep(new THREE.MeshBasicMaterial({ color: ctx.color(seat), transparent: true, opacity: 0.9, depthWrite: false }))); aim.rotation.x = -PI / 2; aim.visible = false; scene.add(aim, ch.root);
      return { i, seat, ch, ring, aim, x: 0, z: 0, h: 0, vx: 0, vz: 0, hp: HP, out: false, stun: 0, cool: 0, inv: 0, hold: null, swingT: 0, ui: '', wins: 0, first: 0, kos: 0, downs: 0, hits: 0, heckles: 0, ax: 0, az: 0, acool: 0, botA: rnd() * 6, tgt: null };
    });

    // ----- the HUD: wanted posters with a bar each, a round sign, and the room's chatter -----
    hud.innerHTML = `<div class="sign"><b class="rd"></b><span class="clk"></span></div><div class="say"></div>
      <div class="posters">${F.map(c => `<div class="pst" style="--pc:${ctx.color(c.seat)}"><small>WANTED</small><b>${esc(c.seat.name)}</b><i><u></u></i><em></em></div>`).join('')}</div>`;
    function esc(s) { return String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]); }
    const el = { rd: hud.querySelector('.sign .rd'), clk: hud.querySelector('.sign .clk'), say: hud.querySelector('.say'), pst: [...hud.querySelectorAll('.pst')] };
    let sayT = 0; const say = t => { el.say.textContent = t; el.say.classList.remove('pop'); void el.say.offsetWidth; el.say.classList.add('pop'); sayT = 2.6; };
    function posters() { el.pst.forEach((e, i) => { const c = F[i]; e.classList.toggle('out', c.out); e.querySelector('u').style.transform = `scaleX(${Math.max(0, c.hp) / HP})`; e.querySelector('em').textContent = '★'.repeat(c.wins); }); }

    let T = 0, phase = 'intro', pt = 0, round = 0, tR = 0, firstOut = null, shake = 0, restockT = 0, dropT = 0, lastCall = false;
    const cam = { x: 0, z: 0.4, d: 1 };
    const G = { scene, camera, done: false, results: [], headline: '', F, items, get phase() { return phase; }, get round() { return round; } };

    // ----- phone screens: what the two buttons say depends on what is in your hand -----
    function screen(c, force) {
      const key = c.out ? 'out' : c.hold ? c.hold.k : 'hands';
      if (!force && c.ui === key) return; c.ui = key;
      if (c.out) { ctx.screen(c.seat, { kind: 'stick', hint: 'Aim from the crowd', buttons: [{ label: 'HECKLE', sub: 'lob a bottle at the crosshair' }] }); return; }
      if (c.hold) ctx.screen(c.seat, { kind: 'stick', hint: c.hold.k === 'chair' ? 'You have a chair' : 'You have a bottle', buttons: [{ label: c.hold.k === 'chair' ? 'SWING' : 'SMASH', sub: 'over the head in front' }, { label: 'THROW', sub: 'at whoever you face' }] });
      else ctx.screen(c.seat, { kind: 'stick', hint: 'Fight', buttons: [{ label: 'PUNCH', sub: 'the one in front' }, { label: 'GRAB', sub: 'a chair or a bottle' }] });
    }

    function startRound() {
      round++; phase = 'intro'; pt = ctx.test ? 1 : 3; tR = 0; firstOut = null; lastCall = false; restockT = 0; dropT = 0;
      for (const it of items) { it.st = 'gone'; it.by = null; }
      for (const b of bits) b.life = 0;
      // chairs: two at each table and a few along the walls
      let ci = 0; for (const [x, z] of TABLES) for (const s of [-1, 1]) placeChair(chairs[ci++], x + s * 1.05, z + (rnd() - 0.5) * 0.3, s > 0 ? -PI / 2 : PI / 2);
      for (const [x, z] of [[-7.4, 2.9], [7.4, 2.8], [0.4, -2.6]]) placeChair(chairs[ci++], x, z, rnd() * PI * 2);
      SLOTS.forEach((sx, s) => { const b = bottles[s]; Object.assign(b, { st: 'rest', x: sx, y: BAR.top, z: -4.6, h: 0, vx: 0, vy: 0, vz: 0, by: null, spin: 0, tilt: 0, slot: s }); });
      const spots = [[-3.6, 0.2], [3.6, 0.3], [0, -0.2], [-6.2, 1.6], [6.0, 1.5], [-0.2, 2.9], [0.6, -2.4]];
      F.forEach((c, i) => { const [x, z] = spots[i % spots.length]; Object.assign(c, { x, z, h: Math.atan2(-x, -z + 0.5), vx: 0, vz: 0, hp: HP, out: false, stun: 0, cool: 0, inv: 0, hold: null, swingT: 0, tgt: null, acool: 0 }); c.ch.st.move = 'stand'; c.ch.st.spin = 0; c.ring.visible = true; c.aim.visible = false; c.ui = ''; screen(c, true); ctx.status(c.seat, { msg: `ROUND ${round} OF ${ROUNDS}` }); });
      posters(); el.rd.textContent = `ROUND ${round} OF ${ROUNDS}`; say(round === 1 ? 'EVERYBODY STAND UP SLOW' : `ROUND ${round}. SOMEBODY SWEEP THE GLASS.`);
      ctx.banner(`ROUND ${round}`, 'last one standing drinks free', ctx.test ? 0.8 : 2.4);
    }

    // ----- hurting people -----
    function hurt(v, dmg, from, kind, dirx, dirz, push = 5, stun = 0.4) {
      if (v.out || v.inv > 0 || phase !== 'fight') return false;
      v.hp -= dmg; v.inv = 0.3; v.stun = Math.max(v.stun, stun); v.vx += dirx * push; v.vz += dirz * push; v.ch.st.squash = 1; shake = Math.max(shake, kind === 'chair' || kind === 'swing' ? 0.5 : 0.25);
      if (from && from !== v) from.hits++;
      if (!v.seat.bot) ctx.vibrate(v.seat, kind === 'punch' ? 80 : 220);
      const a = from ? from.seat.name : '', b = v.seat.name;
      if (kind === 'chair' || kind === 'swing') { say(pickOf(SAY.chair(a, b))); snd('bf-wood', 'thud', 0.9); }
      else if (kind === 'bottle' || kind === 'smash') { say(pickOf(SAY.bottle(a, b))); }
      else if (kind === 'heckle') { say(pickOf(SAY.heckle(a, b))); }
      else if (kind === 'fall') say(pickOf(SAY.fall(b)));
      else { if (Math.random() < 0.4) say(pickOf(SAY.punch(a, b))); snd(Math.random() < 0.5 ? 'bf-punch' : 'bf-punch2', 'thud', 0.7); }
      if (v.hold && stun >= 0.6) drop(v);
      if (v.hp <= 0) ko(v, from);
      posters(); return true;
    }
    function ko(v, from) {
      v.out = true; v.hp = 0; v.downs++; v.stun = 0; v.ch.st.move = 'sit'; v.ch.st.spin = -1.25; v.ring.visible = false;
      if (v.hold) drop(v);
      if (!firstOut) { firstOut = v; v.first++; }
      if (from && from !== v && !from.out) from.kos++;
      v.ax = v.x; v.az = Math.min(Z1, v.z + 1); v.acool = ctx.test ? 0.3 : 1.5;
      say(pickOf(SAY.ko(v.seat.name))); ctx.tone({ type: 'triangle', f0: 600, f1: 90, dur: 0.6, vol: 0.12 }); if (!v.seat.bot) ctx.vibrate(v.seat, 500);
      screen(v, true); ctx.status(v.seat, { msg: 'OUT COLD' }); posters();
    }
    function drop(c) { // whatever was in the hand falls: a chair lands, a bottle breaks
      const it = c.hold; c.hold = null; if (!it) return;
      if (it.k === 'chair') placeChair(it, c.x + Math.sin(c.h) * 0.5, c.z + Math.cos(c.h) * 0.5, c.h); else breakItem(it);
      screen(c);
    }
    function breakItem(it) {
      if (it.k === 'chair') { burst(it.x, Math.max(0.4, it.y + 0.4), it.z, false, null, 16); snd('bf-wood', 'thud', 0.8); }
      else { burst(it.x, Math.max(0.15, it.y + 0.2), it.z, true, BOTTLE_COLS[it.i % BOTTLE_COLS.length], 12); snd(Math.random() < 0.5 ? 'bf-glass' : 'bf-glass2', 'buzz', 0.8); }
      it.st = 'gone'; it.by = null;
    }

    // ----- grabbing, swinging, throwing -----
    const reachOf = (c, it) => {
      if (it.st !== 'rest') return 99;
      if (it.slot >= 0) return c.z < -3.25 ? Math.abs(c.x - it.x) : 99; // a bottle on the bar: stand at the bar in front of it
      return Math.hypot(it.x - (c.x + Math.sin(c.h) * 0.35), it.z - (c.z + Math.cos(c.h) * 0.35));
    };
    const nearestGrab = c => { let best = null, bd = 1.15; for (const it of items) { const d = reachOf(c, it); if (d < bd) { bd = d; best = it; } } return best; };
    function grab(c) {
      const it = nearestGrab(c); if (!it) return false;
      it.st = 'held'; it.by = c; it.slot = -1; c.hold = it; c.cool = 0.25; snd(it.k === 'chair' ? 'bf-wood' : 'bf-glass2', 'click', 0.35); screen(c); return true;
    }
    // the friend in front, inside an arc: an easy aim on a phone
    const inFront = (c, range, arc = 0.75) => { let best = null, bd = range; for (const o of F) { if (o === c || o.out) continue; const dx = o.x - c.x, dz = o.z - c.z, d = Math.hypot(dx, dz); if (d < bd && Math.abs(angDiff(Math.atan2(dx, dz), c.h)) < arc) { bd = d; best = o; } } return best; };
    function melee(c) {
      c.cool = c.hold ? 0.7 : 0.42; c.swingT = 0.001;
      const it = c.hold, range = it ? (it.k === 'chair' ? 1.65 : 1.4) : 1.25, v = inFront(c, range, it ? 0.9 : 0.75);
      if (!v) { ctx.tone({ type: 'sine', f0: 300, f1: 200, dur: 0.08, vol: 0.05 }); return; }
      const d = Math.hypot(v.x - c.x, v.z - c.z) || 1, dx = (v.x - c.x) / d, dz = (v.z - c.z) / d;
      if (!it) hurt(v, DMG.punch, c, 'punch', dx, dz, 4, 0.3);
      else if (it.k === 'chair') { if (hurt(v, DMG.swing, c, 'swing', dx, dz, 8, 1.1)) { c.hold = null; it.x = v.x; it.y = 1; it.z = v.z; breakItem(it); screen(c); } }
      else if (hurt(v, DMG.smash, c, 'smash', dx, dz, 5, 0.9)) { c.hold = null; it.x = v.x; it.y = 1.6; it.z = v.z; breakItem(it); screen(c); }
    }
    function throwIt(c) {
      const it = c.hold; if (!it) return; c.hold = null; c.cool = 0.45; c.swingT = 0.001; screen(c);
      // a little help: a throw turns toward the nearest friend within 25 degrees of where you face
      let h = c.h; const v = inFront(c, 11, 0.44); if (v) h = Math.atan2(v.x - c.x, v.z - c.z);
      const sp = it.k === 'chair' ? 11 : 14, d = v ? Math.hypot(v.x - c.x, v.z - c.z) : 8, tFly = Math.max(0.15, d / sp);
      Object.assign(it, { st: 'fly', by: c, x: c.x + Math.sin(h) * 0.5, z: c.z + Math.cos(h) * 0.5, y: 1.5, vx: Math.sin(h) * sp, vz: Math.cos(h) * sp, vy: Math.min(3, (1.0 - 1.5 + 8 * tFly * tFly) / tFly), spin: it.k === 'chair' ? 9 : 16, h });
      ctx.tone({ type: 'sine', f0: 500, f1: 900, dur: 0.12, vol: 0.05 });
    }
    // the crowd at the door hits as hard as two hecklers at most, however many are out: a big crowd used to finish the last two
    // standing in a few seconds (with six bots a round lasted about 20 s)
    function heckleDmg() { const n = F.filter(c => c.out).length; return DMG.heckle * Math.min(1, 2 / Math.max(1, n)); }
    function heckle(c) { // a bottle from the crowd at the door, landing on the crosshair in 0.9 s
      const it = freeBottle(); if (!it) return; c.acool = ctx.test ? 1 : 3.5; c.heckles++;
      const x0 = c.ax * 0.6, z0 = 9, y0 = 4.2, t = 0.9;
      Object.assign(it, { st: 'fly', by: c, heck: true, x: x0, y: y0, z: z0, vx: (c.ax - x0) / t, vz: (c.az - z0) / t, vy: (0.05 - y0 + 8 * t * t) / t, spin: 14, h: 0, slot: -1 });
    }
    function chairDrop() { // the balcony drops a fresh chair onto a free spot, with a shadow warning
      const it = chairs.find(ch => ch.st === 'gone'); if (!it) return;
      let x = 0, z = 0; for (let k = 0; k < 12; k++) { x = -7 + rnd() * 14; z = -2.8 + rnd() * 6; if (TABLES.every(([tx, tz]) => Math.hypot(x - tx, z - tz) > TR + 0.6)) break; }
      Object.assign(it, { st: 'fly', by: null, fall: true, x, y: 7, z, vx: 0, vz: 0, vy: 0, spin: 3, h: rnd() * PI * 2, slot: -1 });
    }

    // ----- moving circles around the room -----
    function boxOut(o, r, b) { const cx = Math.max(b.x0, Math.min(b.x1, o.x)), cz = Math.max(b.z0, Math.min(b.z1, o.z)), dx = o.x - cx, dz = o.z - cz, d = Math.hypot(dx, dz); if (d < r) { if (d > 1e-4) { o.x = cx + dx / d * r; o.z = cz + dz / d * r; } else o.z = b.z1 + r; return true; } return false; }
    function keepIn(o, r) {
      for (const [tx, tz] of TABLES) { const dx = o.x - tx, dz = o.z - tz, d = Math.hypot(dx, dz), m = TR + r; if (d < m && d > 1e-4) { o.x = tx + dx / d * m; o.z = tz + dz / d * m; } }
      boxOut(o, r, PIANO); boxOut(o, r, BAR);
      o.x = Math.max(X0 + r, Math.min(X1 - r, o.x)); o.z = Math.max(Z0, Math.min(Z1, o.z));
    }

    // ----- bots: grab something if it is close, then throw it or swing it; otherwise punch the nearest -----
    function bot(c) {
      const none = { x: 0, y: 0, b0: false, b1: false };
      if (c.out) { // a heckler bot drifts its crosshair onto someone and lobs
        const t = F.filter(o => !o.out)[(c.i + round) % Math.max(1, F.filter(o => !o.out).length)]; if (!t) return none;
        const dx = t.x - c.ax, dz = t.z - c.az, d = Math.hypot(dx, dz) || 1; return { x: d > 0.3 ? dx / d : 0, y: d > 0.3 ? -dz / d : 0, b0: d < 0.8 && Math.random() < 0.05 };
      }
      if (c.stun > 0) return none;
      if (!c.tgt || c.tgt.out || Math.random() < 0.004) { let bd = 1e9; c.tgt = null; for (const o of F) { if (o === c || o.out) continue; const d = Math.hypot(o.x - c.x, o.z - c.z) + (o.seat.bot ? 0 : -1.5) + Math.random() * 2; if (d < bd) { bd = d; c.tgt = o; } } }
      const t = c.tgt; if (!t) return none;
      const dx = t.x - c.x, dz = t.z - c.z, d = Math.hypot(dx, dz) || 1, face = Math.abs(angDiff(Math.atan2(dx, dz), c.h)), wob = Math.sin(T * 1.3 + c.botA) * 0.35;
      let gx = dx / d, gz = dz / d, mag = 1, b0 = false, b1 = false;
      if (!c.hold) {
        let want = null, wd = Math.min(6, d + 0.5); for (const it of items) { if (it.st !== 'rest') continue; const px = it.x, pz = it.slot >= 0 ? -3.6 : it.z, id = Math.hypot(px - c.x, pz - c.z); if (id < wd) { wd = id; want = it; } }
        if (want && d > 1.6) { const px = want.x, pz = want.slot >= 0 ? -3.6 : want.z; const ix = px - c.x, iz = pz - c.z, id = Math.hypot(ix, iz) || 1; gx = ix / id; gz = iz / id; mag = id < 0.5 ? 0.25 : 1; if (nearestGrab(c) && c.cool <= 0 && Math.random() < 0.2) b1 = true; }
        else if (d < 1.2) { mag = 0.2; if (face < 0.6 && c.cool <= 0 && Math.random() < 0.25) b0 = true; }
      } else {
        if (d < 1.5) { mag = 0.2; if (face < 0.8 && c.cool <= 0 && Math.random() < 0.2) b0 = true; }
        else if (d < 8) { mag = d > 4.5 ? 1 : 0.22; if (face < 0.35 && c.cool <= 0 && Math.random() < 0.06) b1 = true; }
      }
      if (mag > 0.5) { const s = wob; const rx = gx - gz * s, rz = gz + gx * s, m = Math.hypot(rx, rz) || 1; gx = rx / m; gz = rz / m; }
      return { x: gx * mag, y: -gz * mag, b0, b1 };
    }

    function endRound(timeUp) {
      phase = 'over'; pt = ctx.test ? 1.2 : 3.4; const left = F.filter(c => !c.out);
      let win = left; if (timeUp && left.length > 1) { const top = Math.max(...left.map(c => c.hp)); win = left.filter(c => c.hp === top); }
      for (const c of win) { c.wins++; c.ch.st.move = 'cheer'; }
      for (const c of F) { if (c.hold) drop(c); c.aim.visible = false; }
      ctx.banner(win.length ? `${win.map(c => c.seat.name).join(' & ')} ${timeUp ? 'WINS ON POINTS' : 'IS STILL STANDING'}` : 'EVERYBODY IS ON THE FLOOR', firstOut ? `${firstOut.seat.name} went down first: that is a sip` : '', pt);
      snd('bf-win', 'ding', 0.8); posters();
      for (const c of F) ctx.screen(c.seat, { kind: 'wait', title: win.includes(c) ? 'Still standing' : c.out ? 'Out cold' : 'Lost on points', body: c === firstOut ? 'You went down first. Drink.' : win.includes(c) ? 'Drinks are on the house.' : 'Walk it off.' });
    }
    function finish() {
      const best = Math.max(...F.map(c => c.wins)), top = F.filter(c => c.wins === best && best > 0);
      G.results = F.map(c => ({ id: c.seat.uid, take: c.first, give: top.includes(c) ? 2 : 0, win: top.includes(c), note: top.includes(c) ? `Won ${c.wins} round${c.wins === 1 ? '' : 's'}` : c.kos ? `${c.kos} knockout${c.kos === 1 ? '' : 's'}` : c.first ? `Down first ${c.first}×` : `${c.hits} hits` }));
      G.headline = top.length ? `${top.map(c => c.seat.name).join(' & ')} cleaned out the saloon` : 'Nobody won the bar fight';
      G.done = true;
    }

    const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), ZERO = new THREE.Vector3(0, 0, 0), _hp = new THREE.Vector3();
    G.update = dt => {
      T += dt; pt -= dt; if ((sayT -= dt) <= 0) el.say.classList.remove('pop');
      if (phase === 'intro') { if (pt <= 0) { phase = 'fight'; ctx.banner('FIGHT', '', 0.8); say(pickOf(SAY.start)); snd('bf-bell', 'ding', 0.9); } }
      else if (phase === 'over') { if (pt <= 0) { if (round >= ROUNDS) finish(); else startRound(); } }
      const fighting = phase === 'fight'; if (fighting) tR += dt;
      const left = Math.max(0, LIMIT - tR); el.clk.textContent = fighting || phase === 'over' ? `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}` : '';
      if (fighting && !lastCall && left < 10) { lastCall = true; say('LAST CALL'); ctx.banner('LAST CALL', 'most health left wins on points', 1.4); }
      // the bartender restocks the bar; the balcony drops a chair when the floor runs low
      if (fighting) {
        if ((restockT -= dt) <= 0) { restockT = ctx.test ? 1.5 : 3.2; const s = SLOTS.findIndex((_, k) => !bottles.some(b => b.st === 'rest' && b.slot === k)); const b = s >= 0 && freeBottle(); if (b) { Object.assign(b, { st: 'rest', x: SLOTS[s], y: BAR.top, z: -4.6, vx: 0, vy: 0, vz: 0, by: null, spin: 0, tilt: 0, slot: s, heck: false }); tender.userData.to = SLOTS[s]; } }
        if ((dropT -= dt) <= 0) { dropT = 5; if (chairs.filter(ch => ch.st !== 'gone').length < 7) chairDrop(); }
      }
      // the bartender walks to wherever he is pouring and ducks while things fly; the piano player plays on, regardless
      { const to = tender.userData.to ?? 0, flying = items.some(it => it.st === 'fly'); tender.position.x += (to - tender.position.x) * Math.min(1, dt * 3); tender.position.y += ((flying ? -0.55 : 0) - tender.position.y) * Math.min(1, dt * 8); }
      pianist.position.y = Math.abs(Math.sin(T * 9)) * 0.05; pianist.rotation.z = Math.sin(T * 4.5) * 0.06;
      poolM.opacity = 0.11 + Math.sin(T * 17) * 0.008;

      // ----- the brawlers -----
      for (const c of F) {
        const k = ctx.ctl(c.seat), b = c.seat.bot && fighting ? bot(c) : null;
        const sx = b ? b.x : k.x, sy = b ? b.y : k.y, p0 = b ? b.b0 : k.pressed(0), p1 = b ? b.b1 : k.pressed(1);
        c.cool -= dt; c.inv -= dt; c.acool -= dt;
        if (c.swingT > 0) { c.swingT += dt / 0.3; if (c.swingT >= 1) c.swingT = 0; }
        if (c.out) {
          c.aim.visible = fighting;
          if (fighting) { c.ax = Math.max(X0, Math.min(X1, c.ax + sx * 8 * dt)); c.az = Math.max(Z0 - 0.3, Math.min(Z1, c.az - sy * 8 * dt)); c.aim.position.set(c.ax, 0.05, c.az); c.aim.scale.setScalar(c.acool > 0 ? 0.6 : 1 + Math.sin(T * 8) * 0.08); if (p0 && c.acool <= 0) heckle(c); }
          c.vx *= 1 - Math.min(1, dt * 6); c.vz *= 1 - Math.min(1, dt * 6); c.x += c.vx * dt; c.z += c.vz * dt; keepIn(c, RAD);
          c.ch.st.move = 'sit'; c.ch.st.spin += (-1.25 - c.ch.st.spin) * Math.min(1, dt * 6);
        } else if (!fighting) { c.vx = c.vz = 0; if (phase !== 'over') c.ch.st.move = 'stand'; }
        else {
          if (c.stun > 0) { c.stun -= dt; c.ch.st.move = c.stun > 0.5 ? 'sit' : 'panic'; }
          else {
            const m = Math.min(1, Math.hypot(sx, sy)), sp = c.hold && c.hold.k === 'chair' ? 3.6 : 4.4;
            c.vx += (sx * sp - c.vx) * Math.min(1, dt * 18); c.vz += (-sy * sp - c.vz) * Math.min(1, dt * 18); // (at 10 a brawler took a fifth of a second to get going and to stop: it read as sliding)
            if (m > 0.12) c.h = Math.atan2(sx, -sy);
            c.ch.st.move = c.swingT > 0 ? 'swing' : c.hold && c.hold.k === 'chair' ? (m > 0.15 ? 'carry' : 'carry') : m > 0.15 ? 'run' : 'stand'; c.ch.st.rate = 12;
            if (c.cool <= 0 && p0) melee(c);
            else if (c.cool <= 0 && p1) { if (c.hold) throwIt(c); else grab(c); }
          }
          c.ch.st.swingT = c.swingT;
          if (c.stun > 0) { c.vx *= 1 - Math.min(1, dt * 4); c.vz *= 1 - Math.min(1, dt * 4); }
          c.x += c.vx * dt; c.z += c.vz * dt; keepIn(c, RAD);
        }
      }
      // brawlers push each other apart (the knocked-out lie where they fell)
      const live = F.filter(c => !c.out);
      for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) { const a = live[i], b = live[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); if (d < RAD * 2 && d > 1e-3) { const p = (RAD * 2 - d) / 2; a.x -= dx / d * p; a.z -= dz / d * p; b.x += dx / d * p; b.z += dz / d * p; } }

      // ----- flying things -----
      for (const it of items) {
        if (it.st !== 'fly') continue;
        it.vy -= 16 * dt; it.x += it.vx * dt; it.y += it.vy * dt; it.z += it.vz * dt; it.tilt = (it.tilt || 0) + it.spin * dt;
        // a hit: anyone standing (not the thrower) whose body is where it is
        const hr = it.k === 'chair' ? 0.85 : 0.6;
        if (fighting && it.y < 2.1 && it.y > 0.05) for (const v of F) {
          if (v.out || v === it.by || v.inv > 0) continue;
          if (Math.hypot(v.x - it.x, v.z - it.z) < hr) {
            const sp = Math.hypot(it.vx, it.vz) || 1, kind = it.fall ? 'fall' : it.heck ? 'heckle' : it.k;
            const by = it.by && !it.fall ? it.by : null;
            hurt(v, kind === 'heckle' ? heckleDmg() : DMG[kind], by, kind, it.vx / sp, it.vz / sp, it.k === 'chair' ? 9 : 5, it.k === 'chair' ? 1.3 : 0.9);
            it.fall = false; it.heck = false; breakItem(it); break;
          }
        }
        if (it.st !== 'fly') continue;
        const ground = it.k === 'chair' ? 0 : 0.04, behindBar = it.x > BAR.x0 && it.x < BAR.x1 && it.z < BAR.z1 && it.z > BAR.z0 - 0.5 && it.y < BAR.top + 0.1;
        const offRoom = it.x < -9.6 || it.x > 9.6 || it.z < -6.1 || (it.z > 8 && !it.heck);
        if (it.k === 'bottle') { if (it.y <= ground || behindBar || offRoom) { it.y = Math.max(it.y, ground); it.x = Math.max(-9.4, Math.min(9.4, it.x)); it.z = Math.max(-5.9, it.z); it.heck = false; breakItem(it); } }
        else if (it.y <= 0 || behindBar || offRoom) { // a chair that misses lands and can be picked up again (unless it hit a wall hard)
          if (offRoom || behindBar) { it.x = Math.max(-9.2, Math.min(9.2, it.x)); it.z = Math.max(-3.9, Math.min(5.6, it.z)); }
          if (it.fall) { it.fall = false; burst(it.x, 0.2, it.z, false, null, 6); }
          placeChair(it, it.x, it.z, it.h + it.tilt); keepIn(it, 0.3); snd('bf-wood', 'thud', 0.4);
        }
      }
      // round over? (one standing, or the clock)
      if (fighting) { const up = live.length; if ((n > 1 && up <= 1) || (n === 1 && up === 0)) endRound(false); else if (tR >= LIMIT) endRound(true); }

      // ----- draw: the people -----
      for (const c of F) {
        c.ch.root.position.set(c.x, 0, c.z); c.ch.root.rotation.y = c.h; c.ch.update(T, dt);
        if (!c.out) c.ring.material.opacity = c.inv > 0 ? 0.3 : 0.85;
      }
      // the chairs and the bottles: on the floor, on the bar, in a hand, in the air
      for (const it of items) {
        const IM = it.k === 'chair' ? chairIM : bottleIM;
        if (it.st === 'gone') { _m.compose(ZERO, _q.identity(), ZERO); IM.setMatrixAt(it.i, _m); continue; }
        if (it.st === 'held' && it.by) {
          const c = it.by;
          if (it.k === 'chair') { const sw = c.swingT > 0 ? Math.sin(c.swingT * PI) : 0; _p.set(c.x + Math.sin(c.h) * (0.15 + sw * 0.9), c.ch.height * 1.12 + 0.15 - sw * 0.7, c.z + Math.cos(c.h) * (0.15 + sw * 0.9)); _e.set(PI + sw * 1.2, c.h, 0, 'YXZ'); }
          else { c.ch.hand.getWorldPosition(_hp); _p.copy(_hp); _p.y -= 0.1; _e.set(c.swingT > 0 ? -1.2 : 0.3, c.h, 0, 'YXZ'); }
          _q.setFromEuler(_e); _m.compose(_p, _q, _s); IM.setMatrixAt(it.i, _m); continue;
        }
        _p.set(it.x, it.y, it.z);
        if (it.st === 'fly') _e.set(it.tilt || 0, it.h || 0, 0, 'YXZ'); else _e.set(0, it.h || 0, 0, 'YXZ');
        _q.setFromEuler(_e); _m.compose(_p, _q, _s); IM.setMatrixAt(it.i, _m);
      }
      chairIM.instanceMatrix.needsUpdate = true; bottleIM.instanceMatrix.needsUpdate = true;
      // splinters and glass
      for (let i = 0; i < NBIT; i++) {
        const b = bits[i];
        if (b.life <= 0) { _m.compose(ZERO, _q.identity(), ZERO); bitIM.setMatrixAt(i, _m); continue; }
        b.life -= dt; b.vy -= 16 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.r += dt * 9;
        if (b.y < 0.02) { b.y = 0.02; b.vy *= -0.3; b.vx *= 0.6; b.vz *= 0.6; }
        _p.set(b.x, b.y, b.z); _q.setFromEuler(_e.set(b.r, b.r * 0.7, 0)); const s = b.sc * Math.min(1, b.life * 3); _s.set(s, s, s); _m.compose(_p, _q, _s); bitIM.setMatrixAt(i, _m); _s.set(1, 1, 1);
      }
      bitIM.instanceMatrix.needsUpdate = true;

      // ----- the camera: from the doorway, easing toward the fight and closer as fewer are left -----
      let x0 = 99, x1 = -99, z0 = 99, z1 = -99; const pts = live.length ? live : F;
      for (const c of pts) { x0 = Math.min(x0, c.x); x1 = Math.max(x1, c.x); z0 = Math.min(z0, c.z); z1 = Math.max(z1, c.z); }
      const span = Math.max((x1 - x0) / Math.max(1.2, camera.aspect), (z1 - z0) * 0.9), wantD = Math.max(0.72, Math.min(1, (span + 6) / 18));
      const ease = Math.min(1, dt * 1.5); cam.d += (wantD - cam.d) * ease; cam.x += (((x0 + x1) / 2) * (1 - cam.d) * 1.6 - cam.x) * ease; cam.z += (((z0 + z1) / 2) * (1 - cam.d) * 1.2 + 0.4 - cam.z) * ease;
      shake = Math.max(0, shake - dt * 1.8); const kx = (Math.random() - 0.5) * shake * 0.5, kz = (Math.random() - 0.5) * shake * 0.5;
      camera.position.set(cam.x + kx, 17.5 * cam.d, cam.z + 13.2 * cam.d + kz); camera.lookAt(cam.x + kx, 0, cam.z - 0.6 + kz);
    };
    G.dispose = () => { dead = true; ctx.canvas.style.filter = ''; for (const c of F) c.ch.dispose(); scene.traverse(o => { if (o.isMesh && o.userData.baked) o.geometry.dispose(); }); for (const o of own) o.dispose && o.dispose(); chairIM.dispose(); bottleIM.dispose(); bitIM.dispose(); };
    // test hooks
    G.place = (i, x, z, h = 0) => { const c = F[i]; c.x = x; c.z = z; c.h = h; c.vx = c.vz = 0; c.stun = 0; c.cool = 0; c.inv = 0; };
    G.give = (i, k) => { const c = F[i]; if (c.hold) drop(c); const it = k === 'chair' ? chairs.find(ch => ch.st === 'gone') || chairs.find(ch => ch.st === 'rest') : freeBottle(); if (!it) return false; it.st = 'held'; it.by = c; it.slot = -1; c.hold = it; screen(c); return true; };
    G.hit = (i, dmg, by = -1) => { const v = F[i]; v.inv = 0; return hurt(v, dmg, by >= 0 ? F[by] : null, 'punch', 0, 1, 2, 0.2); };
    G.slots = SLOTS; G.bar = BAR; G.heckleDmg = heckleDmg;
    startRound();
    return G;
  },
};
