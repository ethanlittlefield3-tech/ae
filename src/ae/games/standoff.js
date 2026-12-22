// ---------- STANDOFF: a circle in the dust of a one-street town at sundown, everyone with a finger gun ----------
// Every round: fifteen seconds to make deals out loud, then everyone picks, in secret on their phone, one friend to shoot,
// or ducks (twice a game). Two shots and you are down. A duck makes every shot at you miss. A round where nobody drops
// moves the town clock an hour toward noon, and at HIGH NOON one shot is enough. Play until two are left standing.
// Then the TV shows who shot whom: every deal, every betrayal, as a line in the dust.
// No physics engine: the falls, the hats and the tumbleweed fly on hand-made curves. The rules are in standoff-logic.js.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { P, Gp, bake, COLORS } from '../chars.js';
import { rng } from '../rng.js';
import { DUCKS, NOON, START_HOUR, need, target, resolve, settle, tick, botPick, tally } from './standoff-logic.js';

const PI = Math.PI, SUN = '#FF8A3D', CREAM = '#F4E3C1', INK = '#2A140A';
const pickOf = a => a[Math.floor(Math.random() * a.length)];
const SAY = {
  open: ['THIS TOWN AIN\'T BIG ENOUGH FOR ALL OF YOU. I MEASURED.', 'BUSINESS HAS BEEN SLOW. I\'M COUNTING ON YOU.', 'I\'VE GOT BOXES IN EVERY SIZE. TAKE YOUR TIME.'],
  talk: ['TALK IT OUT. LIE IF YOU HAVE TO.', 'MAKE YOUR DEALS. I\'LL BE OVER HERE. MEASURING.', 'PROMISES ARE FREE. BOXES ARE NOT.', 'GO ON. TELL THEM YOU\'RE FRIENDS.'],
  draw: ['HANDS WHERE I CAN SEE THEM… THEN DON\'T.', 'NOW. PICK ONE.', 'DRAW!'],
  quiet: ['NOBODY? TERRIBLE FOR BUSINESS.', 'ALL THAT TALK AND NOT ONE BOX SOLD.', 'THE CLOCK MOVES. NOON IS COMING.'],
  noon: ['HIGH NOON. ONE SHOT DOES IT NOW.', 'TWELVE O\'CLOCK. NO MORE GRAZES.'],
  down: n => [`${n} IS DOWN. I'LL GET MY TAPE.`, `GOODBYE ${n}. PINE OR OAK?`, `${n} TRUSTED THE WRONG FRIEND.`, `${n}: DOWN IN THE DUST.`],
  two: n => [`${n} GOT IT FROM TWO SIDES.`],
  graze: n => [`${n} LOST A HAT. KEEPS THE HEAD.`, `A GRAZE ON ${n}. CLOSE ONE.`],
  duck: n => [`${n} HIT THE DIRT. EVERYBODY MISSED.`, `${n} DUCKED. SMART. RUDE, BUT SMART.`],
  sleep: n => [`${n} FELL ASLEEP STANDING UP. I'LL TAKE IT.`],
  sheriff: ['THE SHERIFF RODE IN. EVERYBODY HOLSTER.'],
  win: n => [`${n} WALK AWAY. I'LL SELL THE BOXES TO SOMEBODY ELSE.`, `${n}. THE LAST ONES STANDING.`],
  draws: ['NOBODY LEFT STANDING? A DRAW. GOOD DAY FOR ME.'],
};
const NPCS = [{ name: 'THE STRANGER', spec: { head: 7, arms: 2, legs: 1, color: 6 }, hex: '#C9B99A' }, { name: 'OLD PETE', spec: { head: 3, arms: 5, legs: 4, color: 1 }, hex: '#B89A5A' }];

export default {
  id: 'standoff', title: 'STANDOFF', color: SUN, phoneBg: '#1E0F08', music: 'trainjob', musicVol: 0.35,
  tagline: 'Everybody has a finger gun. Nobody has a plan.',
  tags: ['Talk it out', 'Last two standing', 'Shoot in secret'],
  story: 'A one-street town. The sun is going down. Somebody owes somebody money, somebody kissed somebody\'s cousin, and now all of you are standing in a circle in the dust with a finger gun. Mortimer the undertaker has a tape measure out. He would love to sell a box or two. Talk your way out, make a deal, then break it. Two shots and you are down. Last two standing walk away.',
  how: ['Fifteen seconds: make deals OUT LOUD. "I\'ll shoot BO if you shoot BO."', 'Then, in secret on your phone, pick one friend to shoot. Or DUCK (twice a game).', 'Two shots and you are down. One shot only takes your hat. A duck makes every shot at you miss.', 'A round where nobody drops moves the clock toward noon. At HIGH NOON one shot drops you.', 'The TV shows who shot whom. Last two standing win.'],
  phone: 'Pick a friend to shoot, or DUCK.\nKnocked out: guess who drops next.',
  drinks: 'Dropped: 2 (first one down: 3). Every graze is a sip. The last two standing hand out 3, the best shot hands out 2, and a right guess from the undertaker\'s bench hands out a sip.',
  wins: 'The last two standing win.',

  create(ctx) {
    const { players, hud } = ctx, n = players.length, L = ctx.quality.L();
    const rnd = rng(ctx.opt('seed', (Math.random() * 1e9) | 0));
    const TALK = ctx.opt('sotalk', ctx.test ? 3 : 15), DRAW = ctx.opt('sodraw', ctx.test ? 4 : 8), MAXR = ctx.opt('sorounds', 12);
    const STARE = ctx.opt('sostare', ctx.test ? 0.6 : 2.4), AFTER = ctx.test ? 1.6 : 4.6, TGT = target(n);
    const own = [], keep = o => { own.push(o); return o; };
    const scene = new THREE.Scene(); scene.fog = new THREE.Fog(0xe0905a, 22, 70);
    const camera = new THREE.PerspectiveCamera(46, innerWidth / innerHeight, 0.1, 200);
    ctx.canvas.style.filter = 'saturate(1.12) contrast(1.05) sepia(.1)';
    if (!ctx.test) for (const [nm, f] of [['so-bang', 'kenney-impact/impactPunch_heavy_002.ogg'], ['so-bell', 'kenney-impact/impactBell_heavy_000.ogg'], ['so-lock', 'kenney-interface/tick_002.ogg'], ['so-fall', 'kenney-impact/impactWood_heavy_001.ogg'], ['so-win', 'kenney-jingles/jingles_PIZZI03.ogg'], ['so-draw', 'kenney-jingles/jingles_STEEL05.ogg']]) ctx.sound(nm, f);
    const snd = (nm, alt, g = 1, r = 1) => ctx.sfx(ctx.hasSound(nm) ? nm : alt, g, r);
    const tex = (w, h, draw, rep) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = keep(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); } return t; };

    // ================= the circle: real players, plus drifters when there are fewer than three =================
    const roster = players.map(s => ({ seat: s, name: s.name, spec: s.spec, hex: ctx.color(s), npc: false }));
    for (let k = 0; roster.length < 3; k++) roster.push({ seat: null, name: NPCS[k].name, spec: NPCS[k].spec, hex: NPCS[k].hex, npc: true });
    const N = roster.length, R = 2.1 + N * 0.27, A0 = 0.35;

    // ================= the town at sundown =================
    {
      const sky = tex(16, 256, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#2c1b4a'); g.addColorStop(0.42, '#9c3f5a'); g.addColorStop(0.62, '#f07a3a'); g.addColorStop(0.72, '#ffc070'); g.addColorStop(1, '#ffd9a0'); x.fillStyle = g; x.fillRect(0, 0, w, h); });
      const dome = new THREE.Mesh(keep(new THREE.SphereGeometry(150, 24, 16)), keep(new THREE.MeshBasicMaterial({ map: sky, side: THREE.BackSide, fog: false, depthWrite: false }))); dome.renderOrder = -1; scene.add(dome);
      const sunT = tex(128, 128, (x, w) => { const g = x.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); g.addColorStop(0, 'rgba(255,250,215,1)'); g.addColorStop(0.32, 'rgba(255,214,120,1)'); g.addColorStop(0.36, 'rgba(255,170,80,.5)'); g.addColorStop(1, 'rgba(255,120,50,0)'); x.fillStyle = g; x.fillRect(0, 0, w, w); });
      const sun = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: sunT, fog: false, depthWrite: false, transparent: true }))); sun.position.set(-120, 14, -40); sun.scale.setScalar(44); scene.add(sun);
    }
    scene.add(new THREE.HemisphereLight(0xffd2a8, 0x6a3a28, 0.9));
    const sunL = new THREE.DirectionalLight(0xffb070, 2.4); sunL.position.set(-14, 5.5, -5); scene.add(sunL); scene.add(sunL.target);
    sunL.castShadow = L.sh; sunL.shadow.mapSize.set(L.map, L.map); sunL.shadow.bias = -0.0008; Object.assign(sunL.shadow.camera, { left: -R - 3, right: R + 3, top: R + 3, bottom: -R - 3, near: 1, far: 40 });
    {
      const sand = tex(256, 256, (x, w, h) => { x.fillStyle = '#c98f5c'; x.fillRect(0, 0, w, h); for (let i = 0; i < 2600; i++) { const v = Math.random(); x.fillStyle = v < 0.5 ? `rgba(120,70,40,${Math.random() * 0.18})` : `rgba(255,220,170,${Math.random() * 0.2})`; x.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 1 + Math.random() * 2); } }, [26, 26]);
      const ground = new THREE.Mesh(keep(new THREE.PlaneGeometry(160, 160)), keep(new THREE.MeshStandardMaterial({ map: sand, roughness: 1 }))); ground.rotation.x = -PI / 2; ground.receiveShadow = true; scene.add(ground);
      const ring = new THREE.Mesh(keep(new THREE.RingGeometry(R - 0.45, R + 0.45, 48)), keep(new THREE.MeshBasicMaterial({ color: 0x7a4a2a, transparent: true, opacity: 0.28, depthWrite: false }))); ring.rotation.x = -PI / 2; ring.position.y = 0.012; scene.add(ring);
    }
    // two rows of false-front buildings along the street, with porches, windows, barrels and cacti: one mesh
    const ZR = R + 4.6, SIGNS = ['SALOON', 'BANK', 'JAIL', 'UNDERTAKER', 'GENERAL STORE', 'HOTEL', 'SHERIFF', 'BARBER'];
    const signGeos = [];
    {
      const town = new THREE.Group(), woods = [0x8a5a36, 0x9c6a40, 0x6e4a30, 0xa07850, 0x7d5034, 0xb08a5c], trim = 0x4a2e1c;
      let k = 0;
      for (const side of [-1, 1]) {
        let x = -22 + side * 1.5;
        while (x < 22) {
          const w = 3.4 + rnd() * 1.6, h = 3.2 + rnd() * 2.2, d = 3.4, cx = x + w / 2, z = side * (ZR + d / 2), fz = side * ZR, out = -side;
          const b = Gp(P(new THREE.BoxGeometry(w, h, d), woods[k % woods.length], [cx, h / 2, z]), P(new THREE.BoxGeometry(w + 0.1, 0.22, 0.12), trim, [cx, h + 0.05, fz + out * 0.04]));
          b.add(P(new THREE.BoxGeometry(w, 0.1, 1.5), trim, [cx, 2.35, fz + out * 0.75]), P(new THREE.BoxGeometry(w, 0.14, 1.5), 0x5a3a24, [cx, 0.07, fz + out * 0.75]));
          for (const px of [cx - w / 2 + 0.15, cx + w / 2 - 0.15]) b.add(P(new THREE.BoxGeometry(0.12, 2.3, 0.12), trim, [px, 1.2, fz + out * 1.45]));
          b.add(P(new THREE.BoxGeometry(0.9, 1.7, 0.06), 0x3a2414, [cx, 0.95, fz + out * 0.03]));
          for (const wx of [cx - w * 0.3, cx + w * 0.3]) b.add(P(new THREE.BoxGeometry(0.7, 0.8, 0.06), 0x2a1a14, [wx, 1.45, fz + out * 0.03]), P(new THREE.BoxGeometry(0.7, 0.7, 0.06), 0x3a2a24, [wx, h - 1.1, fz + out * 0.03]));
          if (rnd() < 0.5) b.add(P(new THREE.CylinderGeometry(0.28, 0.28, 0.75, 10), 0x6a4024, [cx + w / 2 - 0.4, 0.5, fz + out * 1.15]));
          town.add(b);
          // its sign: a plane on the false front, mapped to its word in one shared picture
          const sg = new THREE.PlaneGeometry(Math.min(w - 0.4, 3.2), 0.75), cell = k % SIGNS.length, uv = sg.attributes.uv;
          for (let i = 0; i < uv.count; i++) uv.setXY(i, ((cell % 2) + uv.getX(i)) / 2, 1 - (Math.floor(cell / 2) + 1 - uv.getY(i)) / 4);
          sg.rotateY(side > 0 ? PI : 0); sg.translate(cx, h - 0.45 - (h > 4 ? 0.2 : 0), fz + out * 0.08); signGeos.push(sg);
          x += w + 0.25 + rnd() * 0.8; k++;
        }
      }
      // cacti, a trough, a hitching rail and some far mesas
      const cactus = (x, z, s) => town.add(P(new THREE.CapsuleGeometry(0.22 * s, 1.6 * s, 4, 8), 0x4e7a3a, [x, 1.0 * s, z]), P(new THREE.CapsuleGeometry(0.13 * s, 0.5 * s, 4, 8), 0x4e7a3a, [x + 0.32 * s, 1.2 * s, z], { r: [0, 0, -0.2] }), P(new THREE.CapsuleGeometry(0.12 * s, 0.4 * s, 4, 8), 0x4e7a3a, [x - 0.3 * s, 1.45 * s, z], { r: [0, 0, 0.25] }));
      cactus(-R - 2.6, 1.2, 1); cactus(R + 3.0, -1.6, 0.8); cactus(R + 8, 2.4, 1.2); cactus(-R - 9, -2.2, 1.1);
      town.add(P(new THREE.BoxGeometry(2.0, 0.5, 0.6), 0x6a4428, [R + 1.4, 0.25, ZR - 1.8]), P(new THREE.BoxGeometry(1.8, 0.05, 0.45), 0x4f8aa8, [R + 1.4, 0.48, ZR - 1.8]));
      town.add(P(new THREE.BoxGeometry(2.6, 0.08, 0.08), trim, [-R - 0.8, 0.9, -ZR + 1.9]), P(new THREE.BoxGeometry(0.1, 0.9, 0.1), trim, [-R - 2.0, 0.45, -ZR + 1.9]), P(new THREE.BoxGeometry(0.1, 0.9, 0.1), trim, [-R + 0.4, 0.45, -ZR + 1.9]));
      for (let i = 0; i < 9; i++) { const a = i / 9 * PI * 2 + 0.3, r = 70 + (i % 3) * 8; town.add(P(new THREE.CylinderGeometry(6 + (i % 4) * 2, 9 + (i % 3) * 3, 6 + (i % 5) * 2.4, 7), 0x8a4a3a, [Math.cos(a) * r, 2.5, Math.sin(a) * r])); }
      bake(town, [], { shadows: true }); town.children.forEach(m => { m.receiveShadow = true; }); scene.add(town);
      const signs = tex(1024, 512, (x, w, h) => {
        for (let i = 0; i < SIGNS.length; i++) {
          const cx = (i % 2) * 512, cy = Math.floor(i / 2) * 128; x.fillStyle = ['#e9d6a8', '#d8c090', '#efe0b8'][i % 3]; x.fillRect(cx + 4, cy + 4, 504, 120); x.strokeStyle = '#3a2210'; x.lineWidth = 8; x.strokeRect(cx + 8, cy + 8, 496, 112);
          x.fillStyle = '#3a2210'; x.font = `900 ${SIGNS[i].length > 9 ? 56 : 74}px Oxanium, serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(SIGNS[i], cx + 256, cy + 68, 470);
        }
      });
      const sm = new THREE.Mesh(keep(mergeGeometries(signGeos)), keep(new THREE.MeshStandardMaterial({ map: signs, roughness: 1 }))); signGeos.forEach(g => g.dispose()); scene.add(sm);
    }
    // the clock tower at the end of the street: its hands walk toward noon
    const clock = { hour: START_HOUR, show: START_HOUR };
    {
      const tw = Gp(P(new THREE.BoxGeometry(2.6, 7.4, 2.6), 0x8a5e3c, [0, 3.7, 0]), P(new THREE.ConeGeometry(2.2, 1.8, 4), 0x5a3020, [0, 8.3, 0], { r: [0, PI / 4, 0] }), P(new THREE.BoxGeometry(1.4, 1.2, 1.4), 0x6a4428, [0, 7.8, 0]));
      bake(tw, [], { shadows: true }); tw.position.set(-22 - 2, 0, 0); tw.rotation.y = PI / 2; scene.add(tw); clock.tower = tw;
      const face = tex(256, 256, (x, w) => { x.fillStyle = '#f4ead0'; x.beginPath(); x.arc(128, 128, 120, 0, PI * 2); x.fill(); x.lineWidth = 10; x.strokeStyle = '#3a2210'; x.stroke(); x.fillStyle = '#3a2210'; x.font = '800 30px Oxanium, serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; for (let i = 1; i <= 12; i++) { const a = i / 12 * PI * 2; x.fillText(String(i), 128 + Math.sin(a) * 92, 128 - Math.cos(a) * 92); } });
      const fm = new THREE.Mesh(keep(new THREE.CircleGeometry(1.05, 28)), keep(new THREE.MeshBasicMaterial({ map: face }))); fm.position.set(0, 5.9, 1.32); tw.add(fm);
      const handM = keep(new THREE.MeshBasicMaterial({ color: 0x1a0e06 }));
      const hh = new THREE.Mesh(keep(new THREE.BoxGeometry(0.09, 0.55, 0.03)), handM); hh.geometry.translate(0, 0.24, 0); hh.position.set(0, 5.9, 1.36); tw.add(hh);
      const mh = new THREE.Mesh(keep(new THREE.BoxGeometry(0.06, 0.82, 0.03)), handM); mh.geometry.translate(0, 0.38, 0); mh.position.set(0, 5.9, 1.37); tw.add(mh);
      clock.hh = hh; clock.mh = mh;
    }
    // a tumbleweed, a buzzard and drifting dust
    const weed = new THREE.Group();
    {
      const w = new THREE.Group(); for (let i = 0; i < 7; i++) w.add(P(new THREE.TorusGeometry(0.36 + (i % 3) * 0.04, 0.025, 4, 14), 0x8a6a3a, null, { r: [i * 0.9, i * 1.7, i * 0.4] }));
      bake(w, [], { shadows: true }); weed.add(w); weed.position.set(-30, 0.4, 0); scene.add(weed); weed.userData = { v: 0, vy: 0, t: 4 };
    }
    const buzz = new THREE.Group();
    { const b = Gp(P(new THREE.BoxGeometry(1.1, 0.04, 0.26), 0x1a1210, [-0.5, 0, 0], { r: [0, 0, 0.25] }), P(new THREE.BoxGeometry(1.1, 0.04, 0.26), 0x1a1210, [0.5, 0, 0], { r: [0, 0, -0.25] }), P(new THREE.SphereGeometry(0.12, 8, 6), 0x1a1210, [0, 0, 0.1], { s: [1, 0.8, 2] })); bake(b, [], { shadows: false }); buzz.add(b); scene.add(buzz); }
    const dust = (() => {
      const M = 140, pos = new Float32Array(M * 3); for (let i = 0; i < M; i++) { pos[i * 3] = (Math.random() - 0.5) * 30; pos[i * 3 + 1] = Math.random() * 3; pos[i * 3 + 2] = (Math.random() - 0.5) * 20; }
      const g = keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const p = new THREE.Points(g, keep(new THREE.PointsMaterial({ color: 0xffd9a0, size: 0.05, transparent: true, opacity: 0.55, depthWrite: false }))); scene.add(p); return p;
    })();

    // ================= the gunslingers =================
    const hatGeo = (() => { const g = Gp(P(new THREE.CylinderGeometry(0.4, 0.42, 0.035, 18), 0x6a4024, [0, 0, 0]), P(new THREE.CylinderGeometry(0.2, 0.23, 0.26, 14), 0x6a4024, [0, 0.14, 0]), P(new THREE.CylinderGeometry(0.235, 0.235, 0.05, 14), 0x2a1408, [0, 0.04, 0])); bake(g, [], { shadows: true }); return g; })();
    const box = new THREE.Box3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3();
    const Cs = roster.map((r, i) => {
      const ch = ctx.makeChar(r.spec, { shadows: L.sh && 'lite' }), a = A0 + i / N * PI * 2, home = new THREE.Vector3(Math.sin(a) * R, 0, Math.cos(a) * R), face = Math.atan2(-home.x, -home.z);
      const tag = ctx.nameTag(r.name, r.hex, { scale: 1.1 }); tag.position.y = ch.height - ch.hip + 0.75; ch.root.add(tag);
      // a hat on top of whatever head they made
      const headG = ch.body.children[1]; ch.root.updateMatrixWorld(true); box.setFromObject(headG);
      const hat = hatGeo.clone(); const top = headG.worldToLocal(v1.set(0, box.max.y - 0.06, (box.min.z + box.max.z) / 2)); hat.position.copy(top); hat.position.x = 0; hat.rotation.x = -0.12; headG.add(hat);
      // a finger gun on the right hand: a pointing finger and a thumb up
      const skin = new THREE.Color(COLORS[ch.spec.color]).lerp(new THREE.Color(0xffffff), 0.4), fg = Gp(P(new THREE.CapsuleGeometry(0.035, 0.12, 3, 6), skin, [0, -0.1, 0]), P(new THREE.CapsuleGeometry(0.03, 0.06, 3, 6), skin, [0, -0.02, 0.06], { r: [PI / 2, 0, 0] }), P(new THREE.SphereGeometry(0.06, 8, 6), skin, [0, -0.02, 0]));
      bake(fg, [], { shadows: false }); ch.hand.add(fg);
      ch.root.position.copy(home); ch.root.rotation.y = face; scene.add(ch.root);
      return { ...r, i, ch, tag, hat, hatOn: true, hatV: null, headG, arms: [ch.body.children[2], ch.body.children[3]], home, face, yaw: 0,
        out: false, slept: false, down: 0, first: false, fall: -1, ducks: DUCKS, pick: null, call: null, miss: 0, grazes: 0, drops: 0, calls: 0, taken: 0,
        botT: 0, lastBy: [], aimedAt: 0, win: false, note: '', ducking: 0, jit: Math.random() * 10 };
    });
    hatGeo.children.forEach(m => m.geometry && own.push(m.geometry));

    // shots: a streak from the hand to the target, and a flash at the muzzle; one of each per gunslinger
    const streakG = keep(new THREE.CylinderGeometry(0.025, 0.025, 1, 6, 1, true)); streakG.translate(0, 0.5, 0); streakG.rotateX(PI / 2);
    const flashT = tex(64, 64, (x, w) => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,230,1)'); g.addColorStop(0.4, 'rgba(255,200,80,.9)'); g.addColorStop(1, 'rgba(255,120,40,0)'); x.fillStyle = g; x.fillRect(0, 0, w, w); });
    const flashM = keep(new THREE.SpriteMaterial({ map: flashT, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    for (const c of Cs) {
      c.streak = new THREE.Mesh(streakG, keep(new THREE.MeshBasicMaterial({ color: c.hex, transparent: true, opacity: 0, depthWrite: false, fog: false }))); c.streak.visible = false; scene.add(c.streak);
      c.flash = new THREE.Sprite(flashM); c.flash.visible = false; c.flash.scale.setScalar(0.6); scene.add(c.flash);
    }

    // ================= the HUD: wanted posters, the clock, the undertaker =================
    hud.innerHTML = `<div class="so-bars"><i></i><i></i></div>
      <div class="so-top"><div class="so-clock"><div class="dial"><i class="h"></i><i class="m"></i></div><div class="ct"><small>TOWN CLOCK</small><b></b></div></div>
        <div class="so-phase"><b class="what"></b><span class="sub"></span><div class="tm"><b></b></div></div>
        <div class="so-rule"><small>DROPS YOU</small><b></b></div></div>
      <div class="so-mort"><b>MORTIMER · UNDERTAKER</b><span></span></div>
      <div class="so-posters">${Cs.map(c => `<div class="p" style="--pc:${c.hex}"><small>WANTED</small><b class="nm">${c.name}</b><span class="dk"></span><span class="st"></span></div>`).join('')}</div>
      <div class="so-pop"></div><div class="so-flash"></div>`;
    const el = { root: hud, what: hud.querySelector('.so-phase .what'), sub: hud.querySelector('.so-phase .sub'), tm: hud.querySelector('.so-phase .tm b'), clockT: hud.querySelector('.so-clock b'), hH: hud.querySelector('.so-clock .h'), hM: hud.querySelector('.so-clock .m'), rule: hud.querySelector('.so-rule b'), ruleBox: hud.querySelector('.so-rule'), mort: hud.querySelector('.so-mort'), say: hud.querySelector('.so-mort span'), posters: [...hud.querySelectorAll('.so-posters .p')], pop: hud.querySelector('.so-pop'), flash: hud.querySelector('.so-flash') };
    let sayT = 0; const say = t => { el.say.textContent = t; el.mort.classList.remove('pop'); void el.mort.offsetWidth; el.mort.classList.add('pop'); sayT = 5.5; };
    const popText = (t, cls) => { el.pop.textContent = t; el.pop.className = 'so-pop ' + cls; void el.pop.offsetWidth; el.pop.classList.add('on'); };
    const hourText = h => `${h > 12 ? h - 12 : h}:00 ${h >= 12 ? 'PM' : 'AM'}`;

    // ================= the game =================
    let T = 0, phase = 'intro', pt = ctx.test ? 1 : 3.4, round = 0, last = null, over = null, shake = 0, stareI = 0, firstDown = false, wasNoon = false;
    const alive = () => Cs.filter(c => !c.out);
    const noon = () => clock.hour >= NOON;
    const nd = () => need(noon(), alive().length);
    const humans = () => Cs.filter(c => c.seat && !c.seat.bot);
    const picking = () => phase === 'talk' || phase === 'draw';
    const pickId = p => p === 'duck' ? 'duck' : p == null ? null : 's' + p;
    function paintTop() {
      el.clockT.textContent = noon() ? 'HIGH NOON' : hourText(clock.hour);
      el.rule.textContent = nd() === 1 ? 'ONE SHOT' : 'TWO SHOTS'; el.ruleBox.classList.toggle('hot', nd() === 1); el.root.classList.toggle('noon', noon());
    }
    function paintPosters() {
      Cs.forEach((c, i) => {
        const e = el.posters[i], r = last && last.round === round && (phase === 'after' || phase === 'over') ? last : null;
        e.className = 'p' + (c.out ? ' out' : '') + (picking() && c.pick != null && !c.out ? ' in' : '') + (r && r.down.includes(c.i) ? ' hit' : '') + (c.win ? ' win' : '');
        e.querySelector('.dk').innerHTML = c.out ? '' : Array.from({ length: DUCKS }, (_, k) => `<i class="${k < c.ducks ? '' : 'used'}"></i>`).join('');
        let st = '';
        if (c.win) st = 'WALKS AWAY';
        else if (c.out && !(r && r.down.includes(c.i))) st = c.slept ? 'ASLEEP' : 'DOWN';
        else if (r) { const p = r.picks[c.i]; st = p === 'duck' ? 'DUCKED' : p == null ? 'FROZE' : `➜ ${Cs[p].name}`; }
        else if (picking() && !c.out) st = c.pick != null ? 'LOCKED IN' : phase === 'draw' ? '…' : 'TALKING';
        else if (c.out) st = 'DOWN';
        e.querySelector('.st').textContent = st;
      });
    }
    function screen(c) {
      if (!c.seat) return; const s = c.seat;
      if (s.bot) { ctx.screen(s, { kind: 'wait', title: 'bot' }); return; }
      if (phase === 'over') { ctx.screen(s, { kind: 'wait', title: c.win ? 'You walk away' : c.out ? 'Down in the dust' : 'Still standing', body: c.win ? 'Last ones standing.' : '', sub: c.drops ? `You helped drop ${c.drops}.` : '' }); return; }
      if (phase === 'intro') { ctx.screen(s, { kind: 'wait', title: 'Step into the circle', body: 'Hand by your hip. Look at your friends. Do not trust them.' }); return; }
      const others = alive().filter(o => o !== c);
      if (c.out) {
        if (picking()) { ctx.screen(s, { kind: 'pick', title: 'Undertaker\'s bench', body: 'Who drops this round? A right guess hands out a sip.', cols: 2, keep: true, sel: c.call == null ? null : c.call === 'none' ? 'unone' : 'u' + c.call, options: [...alive().map(o => ({ id: 'u' + o.i, label: o.name, color: o.hex })), { id: 'unone', label: 'NOBODY' }] }); return; }
        ctx.screen(s, { kind: 'wait', title: c.slept ? 'Asleep in the dust' : 'Down in the dust', body: 'You still guess who drops next.' }); return;
      }
      if (picking()) {
        const tn = c.pick == null ? '' : c.pick === 'duck' ? 'You are DUCKING.' : `You are shooting ${Cs[c.pick].name}.`;
        ctx.screen(s, { kind: 'pick', title: phase === 'talk' ? 'Make deals. Out loud.' : 'DRAW! Lock it in.', body: `${nd() === 1 ? 'ONE shot drops you now.' : 'Two shots drop you.'} ${tn || 'Pick one, in secret.'}${phase === 'talk' ? ' You can change it until the draw ends.' : ''}`, cols: others.length > 3 ? 2 : 1, keep: true, sel: pickId(c.pick),
          options: [{ id: 'duck', label: 'DUCK', sub: c.ducks ? `${c.ducks} left` : 'none left', off: !c.ducks }, ...others.map(o => ({ id: 's' + o.i, label: o.name, color: o.hex }))] });
        return;
      }
      if (phase === 'stare') { ctx.screen(s, { kind: 'wait', title: 'Steady…', body: c.pick === 'duck' ? 'Ducking.' : c.pick == null ? 'You froze. Hands up!' : `Aiming at ${Cs[c.pick].name}.` }); return; }
      const r = last; const h = r ? r.hits[c.i] || 0 : 0;
      ctx.screen(s, { kind: 'wait', title: h ? `Grazed! ${h > 1 ? `${h} shots` : 'Your hat is gone'}` : 'Still standing', body: r ? (r.by[c.i].length ? `Shot by ${r.by[c.i].map(i => Cs[i].name).join(' & ')}.` : r.picks[c.i] === 'duck' ? 'You ducked.' : 'Nobody hit you.') : '', sub: `Ducks left: ${c.ducks}` });
    }
    const screens = () => { for (const c of Cs) screen(c); };
    const status = c => c.seat && ctx.status(c.seat, { msg: c.win ? 'WALKS AWAY' : c.out ? 'DOWN' : `STANDING · ${c.ducks} DUCK${c.ducks === 1 ? '' : 'S'}` });

    function startRound() {
      round++; phase = 'talk'; pt = TALK; last = last && { ...last, old: true };
      for (const c of Cs) { c.pick = null; c.call = null; c.ducking = 0; c.botT = 0.6 + rnd() * (TALK * 0.85 + DRAW * 0.4); c.streak.visible = false; c.shotAt = null; c.shotT = null; }
      el.what.textContent = `ROUND ${round}: MAKE YOUR DEALS`; el.sub.textContent = 'OUT LOUD · THEN PICK IN SECRET';
      say(pickOf(SAY.talk)); paintTop(); paintPosters(); screens();
      ctx.banner(`ROUND ${round}`, nd() === 1 ? 'one shot drops you' : 'two shots drop you', ctx.test ? 0.6 : 1.8);
    }
    function startDraw() {
      phase = 'draw'; pt = DRAW; el.what.textContent = 'DRAW!'; el.sub.textContent = 'PICK ONE FRIEND · OR DUCK'; popText('DRAW!', 'draw'); say(pickOf(SAY.draw));
      snd('so-draw', 'ding', 0.7); for (const c of Cs) if (c.seat && !c.out) ctx.vibrate(c.seat, 200);
      paintPosters(); screens();
    }
    function startStare() {
      for (const c of alive()) if ((c.npc || (c.seat && c.seat.bot)) && c.pick == null) botChoose(c);
      for (const c of Cs) if (c.out && (c.npc || (c.seat && c.seat.bot)) && c.call == null) botCall(c);
      phase = 'stare'; pt = STARE; stareI = 0; el.root.classList.add('stare'); el.what.textContent = 'STEADY…'; el.sub.textContent = '';
      ctx.tone({ type: 'sine', f0: 1180, f1: 1560, dur: 0.45, vol: 0.09 }); ctx.tone({ type: 'sine', f0: 1560, f1: 1050, dur: 0.6, vol: 0.09, at: 0.5 });
      paintPosters(); screens();
    }
    function bang() {
      const live = alive().map(c => c.i), picks = {}; for (const i of live) picks[i] = Cs[i].pick;
      const k = nd(), r = resolve(live, i => picks[i], k);
      r.round = round; r.picks = picks; r.need = k; last = r;
      for (const i of live) { const c = Cs[i]; if (r.froze.includes(i)) c.miss++; else c.miss = 0; if (picks[i] === 'duck') { c.ducks--; c.ducking = 1; } }
      // undertaker's guesses, from the ones who were already down
      for (const c of Cs) if (c.out && c.call != null && (c.call === 'none' ? r.down.length === 0 : r.down.includes(c.call))) { c.calls++; c.callRight = round; }
      const sleepers = r.froze.filter(i => Cs[i].miss >= 2 && !r.down.includes(i));
      // the shots
      snd('so-bang', 'thud', 1); ctx.noise({ dur: 0.45, vol: 0.5, f: 520 }); ctx.noise({ dur: 0.25, vol: 0.3, f: 1800, at: 0.04 });
      shake = 0.7; el.flash.classList.remove('on'); void el.flash.offsetWidth; el.flash.classList.add('on');
      popText(r.shots.length ? 'BANG!' : '…', r.shots.length ? 'bang' : 'quiet');
      for (const s of r.shots) { const c = Cs[s.from]; c.shotAt = s.to; c.shotHit = s.hit; c.shotT = 0; if (!s.hit) ctx.tone({ type: 'sine', f0: 2600, f1: 700, dur: 0.4, vol: 0.05, at: 0.1 + Math.random() * 0.3 }); }
      for (const i of live) { const c = Cs[i]; c.lastBy = r.shots.filter(s => s.to === i).map(s => s.from); c.aimedAt = c.lastBy.length; c.taken += r.hits[i]; }
      let line = '', gline = '';
      for (const i of live) {
        const c = Cs[i], h = r.hits[i];
        if (r.down.includes(i)) { knock(c); for (const s of r.by[i]) Cs[s].drops++; line = line || pickOf(r.by[i].length > 1 && k === 2 ? SAY.two(c.name) : SAY.down(c.name)); }
        else if (h > 0) { c.grazes += h; popHat(c); gline = gline || pickOf(SAY.graze(c.name)); }
      }
      for (const i of sleepers) { const c = Cs[i]; c.slept = true; knock(c); line = line || pickOf(SAY.sleep(c.name)); }
      const ducker = r.ducked.find(i => r.shots.some(s => s.to === i));
      if (!line && ducker != null) line = pickOf(SAY.duck(Cs[ducker].name));
      line = line || gline;
      const quiet = !r.down.length && !sleepers.length;
      clock.hour = tick(clock.hour, quiet);
      if (!line) line = pickOf(SAY.quiet);
      say(line);
      if (noon() && !wasNoon) { wasNoon = true; setTimeoutless.push({ t: 1.4, f: () => { snd('so-bell', 'ding', 0.9); ctx.banner('HIGH NOON', 'one shot drops you now', ctx.test ? 0.8 : 2.4); say(pickOf(SAY.noon)); } }); }
      const standing = alive().map(c => c.i), taken = Object.fromEntries(Cs.map(c => [c.i, c.taken]));
      over = settle({ standing, fell: r.down, n, round, maxRounds: MAXR, taken });
      phase = 'after'; pt = AFTER; el.root.classList.remove('stare');
      el.what.textContent = r.down.length ? `${r.down.map(i => Cs[i].name).join(' & ')} DOWN` : sleepers.length ? 'ASLEEP ON THEIR FEET' : 'EVERYBODY STILL STANDING';
      el.sub.textContent = 'WHO SHOT WHO'; paintTop(); paintPosters(); screens(); for (const c of Cs) status(c);
    }
    const setTimeoutless = []; // little delayed jobs, counted on the game's own clock (never a page timer)
    function knock(c) {
      c.out = true; c.down = round; c.fall = 0; if (!firstDown) { firstDown = true; c.first = true; } c.ch.st.move = 'tumble'; popHat(c);
      if (c.seat) ctx.vibrate(c.seat, 500); setTimeoutless.push({ t: 0.5, f: () => snd('so-fall', 'thud', 0.6) });
    }
    function popHat(c) {
      if (!c.hatOn) return; c.hatOn = false; scene.attach(c.hat);
      const out = c.home.clone().normalize(); c.hatV = new THREE.Vector3(out.x * 1.6 + (Math.random() - 0.5), 4.2 + Math.random(), out.z * 1.6 + (Math.random() - 0.5)); c.hatW = (Math.random() - 0.5) * 18;
    }
    function finish() {
      phase = 'over'; pt = ctx.opt('soend', ctx.test ? 1.5 : 5);
      const winners = over.winners.map(i => Cs[i]).filter(c => !c.slept);
      for (const c of winners) c.win = true;
      const names = winners.map(c => c.name).join(' & ');
      if (over.why === 'sheriff') { say(SAY.sheriff[0]); ctx.banner('THE SHERIFF RODE IN', winners.length ? `${names}: fewest holes` : 'nobody wins', pt); }
      else if (over.draw) { say(SAY.draws[0]); ctx.banner('A DRAW IN THE DUST', names, pt); }
      else { say(winners.length ? pickOf(SAY.win(names)) : 'THE HOUSE ALWAYS WINS. I AM THE HOUSE.'); ctx.banner(winners.length ? `${names} WALK${winners.length > 1 ? '' : 'S'} AWAY` : 'NOBODY WALKS AWAY', 'last ones standing', pt); }
      el.what.textContent = winners.length ? names : 'NOBODY'; el.sub.textContent = over.why === 'sheriff' ? 'THE SHERIFF RODE IN' : 'WALK AWAY';
      snd('so-win', 'ding', 0.8); paintPosters(); screens(); for (const c of Cs) status(c);
    }
    function results() {
      const real = Cs.filter(c => c.seat), t = tally(real, n);
      G.results = real.map((c, k) => {
        const bits = [c.win ? (over.draw ? 'Shared the draw' : TGT > 1 ? 'Walked away' : 'Last one standing') : c.slept ? 'Fell asleep standing up' : c.out ? (c.first ? 'Down first' : `Down in round ${c.down}`) : 'Still standing',
          t[k].deadeye ? `best shot (${c.drops} drop${c.drops > 1 ? 's' : ''})` : '', c.grazes ? `${c.grazes} graze${c.grazes > 1 ? 's' : ''}` : '', c.calls ? `${c.calls} right guess${c.calls > 1 ? 'es' : ''}` : ''].filter(Boolean);
        return { id: c.seat.uid, take: t[k].take, give: t[k].give, win: c.win, note: bits.join(' · ') };
      });
      const w = Cs.filter(c => c.win && c.seat);
      G.headline = !w.length ? 'Nobody walks away' : over.draw ? `A draw in the dust: ${w.map(c => c.name).join(' & ')}` : `${w.map(c => c.name).join(' & ')} walk${w.length > 1 ? '' : 's'} away`;
      G.done = true;
    }

    // ----- bots: grudges, a herd instinct, a duck when they feel the heat -----
    function botChoose(c) {
      const live = alive().map(o => o.i), lead = [...alive()].filter(o => o !== c).sort((a, b) => (b.drops - a.drops) || (b.ducks - a.ducks))[0];
      c.pick = botPick({ me: c.i, alive: live, ducks: c.ducks, grudge: c.lastBy, aimedAt: c.aimedAt, lead: lead ? lead.i : null, rnd });
    }
    function botCall(c) { const live = alive(); c.call = rnd() < 0.2 || !live.length ? 'none' : live[Math.floor(rnd() * live.length)].i; }
    function choose(c, id) {
      if (!picking()) return;
      if (c.out) { if (id === 'unone') c.call = 'none'; else if (/^u\d+$/.test(id)) { const t = Cs[+id.slice(1)]; if (t && !t.out) c.call = t.i; } screen(c); return; }
      if (id === 'duck') { if (!c.ducks) return; c.pick = 'duck'; }
      else if (/^s\d+$/.test(id)) { const t = Cs[+id.slice(1)]; if (!t || t.out || t === c) return; c.pick = t.i; }
      else return;
      snd('so-lock', 'click', 0.5, 1.2); paintPosters(); screen(c);
    }

    // ----- the camera: a slow hip-height turn from the middle of the circle, a high view to pick, squints, then the lines -----
    const cam = { p: new THREE.Vector3(0, 6, R * 2.4), l: new THREE.Vector3(0, 1, 0), wp: new THREE.Vector3(), wl: new THREE.Vector3(), cut: false };
    const headOf = (c, out) => { c.ch.root.updateMatrixWorld(true); return out.set(0, c.ch.height - 0.5, 0).applyMatrix4(c.ch.root.matrixWorld); };
    function want() {
      const wide = Math.max(1, 1.5 / camera.aspect);
      if (phase === 'talk' || phase === 'intro') { const a = T * 0.22; cam.wp.set(Math.sin(a) * 0.4, 0.95, Math.cos(a) * 0.4); cam.wl.set(Math.sin(a) * -R, 1.25, Math.cos(a) * -R); camera.fov = 52 * Math.min(1.4, wide); return; }
      camera.fov = 44;
      if (phase === 'stare') {
        const live = alive(), c = live[Math.floor(stareI) % live.length]; headOf(c, v2); const into = v3.set(-c.home.x, 0, -c.home.z).normalize();
        const side = v1.set(into.z, 0, -into.x).multiplyScalar(Math.floor(stareI) % 2 ? 0.45 : -0.45); cam.wp.copy(v2).addScaledVector(into, 2.3).add(side).setY(v2.y + 0.12); cam.wl.copy(v2).y += 0.02; camera.fov = 30; return;
      }
      if (phase === 'over') { // the winners from outside the circle, low, the sun behind the camera
        const w = Cs.filter(c => c.win), g = w.length ? w : alive().length ? alive() : Cs, m = v2.set(0, 0, 0); g.forEach(c => m.add(c.home)); m.multiplyScalar(1 / g.length);
        const d = m.lengthSq() > 0.5 ? v3.copy(m).setY(0).normalize() : v3.set(0, 0, 1), a = Math.sin(T * 0.3) * 0.25, ca = Math.cos(a), sa = Math.sin(a);
        cam.wp.set(m.x + (d.x * ca - d.z * sa) * (R * 0.7 + 4.2) * wide, 2.4, m.z + (d.x * sa + d.z * ca) * (R * 0.7 + 4.2) * wide); cam.wl.set(m.x, 1.0, m.z); return;
      }
      const hi = phase === 'after' ? 1.15 : 1;
      cam.wp.set(Math.sin(T * 0.05) * 1.5, (R * 1.75 + 3.2) * hi * wide, (R * 1.55 + 2.6) * wide); cam.wl.set(0, 0.3, 0.2);
    }

    // ================= every frame =================
    const G = { scene, camera, done: false, results: [], headline: '', Cs, get phase() { return phase; }, get round() { return round; }, get hour() { return clock.hour; }, get last() { return last; }, get over() { return over; }, need: nd };
    const ease = x => x < 0 ? 0 : x > 1 ? 1 : 1 - Math.pow(1 - x, 3);
    G.update = dt => {
      T += dt; pt -= dt; shake = Math.max(0, shake - dt);
      for (let i = setTimeoutless.length - 1; i >= 0; i--) if ((setTimeoutless[i].t -= dt) <= 0) { const j = setTimeoutless.splice(i, 1)[0]; if (!G.done) j.f(); }
      if ((sayT -= dt) <= 0) el.mort.classList.remove('pop');
      // ----- the clock of the round -----
      if (phase === 'intro') { if (pt <= 0) startRound(); }
      else if (phase === 'talk') { el.tm.style.transform = `scaleX(${Math.max(0, pt / TALK)})`; if (pt <= 0) startDraw(); }
      else if (phase === 'draw') {
        el.tm.style.transform = `scaleX(${Math.max(0, pt / DRAW)})`;
        const allIn = alive().every(c => c.pick != null);
        if (pt <= 0 || (allIn && DRAW - pt > (ctx.test ? 0.3 : 1.2))) startStare();
      } else if (phase === 'stare') { stareI += dt / STARE * Math.min(3, alive().length); if (pt <= 0) bang(); }
      else if (phase === 'after') { if (pt <= 0) { if (over.over) finish(); else startRound(); } }
      else if (phase === 'over') { if (pt <= 0 && !G.done) results(); }
      // bots and drifters pick (and the ones down guess) while picking is open
      if (picking()) for (const c of Cs) if (c.npc || (c.seat && c.seat.bot)) { if ((c.botT -= dt) <= 0 && (c.out ? c.call == null : c.pick == null)) { if (c.out) botCall(c); else botChoose(c); paintPosters(); } }

      // ----- the people -----
      const shot = phase === 'after' || phase === 'over';
      for (const c of Cs) {
        const ch = c.ch, st = ch.st;
        if (c.fall >= 0) { // blown backwards into the dust, then flat on their back
          c.fall += dt; const k = ease(c.fall / 0.85), out = v1.copy(c.home).normalize();
          ch.root.position.copy(c.home).addScaledVector(out, k * 0.9); ch.root.position.y = Math.sin(Math.min(1, c.fall / 0.85) * PI) * 0.35 - k * (ch.hip - 0.3);
          st.move = 'tumble'; st.spin = -k * PI * 0.48; ch.root.rotation.y = c.face; ch.update(T, dt); continue;
        }
        let yaw = 0;
        if (phase === 'over' && c.win) { st.move = 'cheer'; ch.update(T, dt); ch.root.rotation.y = c.face; continue; }
        const aiming = (phase === 'after' && c.shotAt != null && last && last.round === round && last.picks[c.i] === c.shotAt);
        if (c.ducking && (phase === 'after')) st.move = 'duck';
        else if (phase === 'stare' && c.pick == null && !c.out) st.move = 'panic';
        else st.move = 'stand';
        ch.update(T, dt);
        const Rt = c.arms[1], Lf = c.arms[0];
        if (aiming) { const t = Cs[c.shotAt]; headOf(t, v2); let d = Math.atan2(v2.x - c.home.x, v2.z - c.home.z) - c.face; d = Math.atan2(Math.sin(d), Math.cos(d)); yaw = d; Rt.rotation.set(-1.5 - Math.max(0, 0.15 - (c.shotT || 0)) * 2.5, 0, 0.04); }
        else if (phase === 'draw' || phase === 'stare') { const j = Math.sin(T * 9 + c.jit) * 0.05; Rt.rotation.set(0.2 + j, 0, 0.42); Lf.rotation.set(0.12, 0, -0.42 - j); ch.body.rotation.x += 0.08; if (phase === 'stare') ch.body.position.x = Math.sin(T * 47 + c.jit) * 0.006; }
        else if (phase === 'talk' && !c.out) { // talking with their hands, a little
          const w = Math.sin(T * 3 + c.jit); if (w > 0.6) Lf.rotation.set(-0.9 - (w - 0.6) * 1.2, 0, -0.3);
          const toward = alive().filter(o => o !== c)[Math.floor((T * 0.2 + c.jit) % Math.max(1, alive().length - 1))];
          if (toward) { let d = Math.atan2(toward.home.x - c.home.x, toward.home.z - c.home.z) - c.face; d = Math.atan2(Math.sin(d), Math.cos(d)); ch.body.children[1].rotation.y = Math.max(-0.8, Math.min(0.8, d)); }
        }
        if (phase !== 'talk') ch.body.children[1].rotation.y *= 0.9;
        c.yaw += (yaw - c.yaw) * Math.min(1, dt * (aiming ? 14 : 5)); ch.root.rotation.y = c.face + c.yaw;
        if (c.shotT != null) c.shotT += dt;
      }
      // ----- the streaks and the flashes -----
      for (const c of Cs) {
        const on = shot && c.shotAt != null && last && last.round === round && !last.old && last.picks[c.i] === c.shotAt;
        if (!on) { c.streak.visible = false; c.flash.visible = false; continue; }
        const t = Cs[c.shotAt]; c.ch.hand.getWorldPosition(v1); headOf(t, v2); v2.y -= c.shotHit ? 0.35 : -0.55;
        if (!c.shotHit) v2.addScaledVector(v3.copy(v2).sub(v1).setY(0).normalize(), 2.5); // over the ducker and on into the town
        c.streak.visible = true; c.streak.position.copy(v1); c.streak.lookAt(v2); c.streak.scale.set(1, 1, Math.min(1, (c.shotT || 0) / 0.08) * v1.distanceTo(v2));
        c.streak.material.opacity = phase === 'over' ? 0.25 : Math.max(0.35, 1 - (c.shotT || 0) * 0.2);
        const f = c.shotT || 0; c.flash.visible = f < 0.25; c.flash.position.copy(v1); c.flash.scale.setScalar(0.3 + f * 3);
      }
      // ----- hats in the air -----
      for (const c of Cs) if (c.hatV) { c.hatV.y -= 12 * dt; c.hat.position.addScaledVector(c.hatV, dt); c.hat.rotation.x += c.hatW * dt; c.hat.rotation.z += c.hatW * 0.6 * dt; if (c.hat.position.y <= 0.03) { c.hat.position.y = 0.03; c.hatV = null; c.hat.rotation.set(0, Math.random() * 6, 0); } }
      for (const c of Cs) c.tag.visible = phase !== 'stare';
      // ----- the town: the clock's hands, the tumbleweed, the buzzard, the dust -----
      clock.show += (clock.hour - clock.show) * Math.min(1, dt * 1.6);
      clock.hh.rotation.z = -(clock.show % 12) / 12 * PI * 2; clock.mh.rotation.z = -(clock.show % 1) * PI * 2 - (clock.show - START_HOUR) * PI * 2;
      { const ang = -(clock.show % 12) / 12 * 360, mang = -(clock.show - START_HOUR) * 360; el.hH.style.transform = `rotate(${-ang}deg)`; el.hM.style.transform = `rotate(${-mang}deg)`; }
      const wd = weed.userData; wd.t -= dt;
      if (wd.t <= 0 && weed.position.x < -26) { weed.position.set(-26, 0.4, (rnd() - 0.5) * 2 * (R + 2)); wd.v = 3 + rnd() * 2; wd.t = 18 + rnd() * 12; }
      if (wd.v) { weed.position.x += wd.v * dt; wd.vy -= 9 * dt; weed.position.y += wd.vy * dt; if (weed.position.y < 0.4) { weed.position.y = 0.4; wd.vy = 1.2 + rnd() * 1.6; } weed.rotation.z -= wd.v * dt / 0.4; if (weed.position.x > 26) { weed.position.x = -30; wd.v = 0; } }
      buzz.position.set(Math.cos(T * 0.25) * (R + 3), 9 + Math.sin(T * 0.6) * 0.5, Math.sin(T * 0.25) * (R + 3)); buzz.rotation.set(0, -T * 0.25, 0.35 + Math.sin(T * 1.3) * 0.1);
      dust.rotation.y += dt * 0.02; dust.position.x = Math.sin(T * 0.15) * 2;
      // ----- the camera (hard cuts between squints; everything else glides) -----
      const was = phase === 'stare' ? Math.floor(stareI) : -1; want();
      if (phase === 'stare' && cam.cut !== was) { cam.cut = was; cam.p.copy(cam.wp); cam.l.copy(cam.wl); }
      const k = 1 - Math.exp(-dt * (phase === 'after' ? 3.2 : phase === 'talk' ? 2 : 2.6)); cam.p.lerp(cam.wp, k); cam.l.lerp(cam.wl, k);
      camera.position.copy(cam.p); if (shake > 0) camera.position.add(v3.set((Math.random() - 0.5) * shake * 0.25, (Math.random() - 0.5) * shake * 0.25, 0)); camera.lookAt(cam.l); camera.updateProjectionMatrix();
    };
    G.onPick = (s, id) => { const c = Cs.find(c => c.seat === s); if (c) choose(c, String(id)); };
    G.onQuality = (lv, Lq) => { sunL.castShadow = Lq.sh; sunL.shadow.mapSize.set(Lq.map, Lq.map); if (sunL.shadow.map) { sunL.shadow.map.dispose(); sunL.shadow.map = null; } };
    G.resize = (w, h) => { camera.aspect = w / h; camera.updateProjectionMatrix(); };
    G.dispose = () => { ctx.canvas.style.filter = ''; for (const c of Cs) c.ch.dispose(); scene.traverse(o => { if (o.isMesh && o.userData.baked) o.geometry.dispose(); }); for (const o of own) o.dispose && o.dispose(); sunL.shadow.map && sunL.shadow.map.dispose(); };
    // test hooks: set a pick, skip the wait, drop everyone but some
    G.pick = (i, p) => { const c = Cs[i]; if (!c) return; if (c.out) c.call = p; else c.pick = p; paintPosters(); screen(c); };
    G.skip = () => { pt = 0; }; G.hold = s => { pt = Math.max(pt, s); }; // (tests: keep this moment up while they look)
    G.say = say; // (tests: Mortimer's bubble is only up while he talks)
    G.setHour = h => { clock.hour = h; wasNoon = h >= NOON; paintTop(); };
    G.dropAllBut = keepI => { for (const c of Cs) if (!keepI.includes(c.i) && !c.out) knock(c); over = { over: true, winners: [...keepI], draw: false, why: 'last' }; finish(); };

    for (const c of Cs) { status(c); screen(c); }
    say(pickOf(SAY.open)); ctx.banner('STANDOFF', 'last two standing', ctx.test ? 0.8 : 2.8);
    el.what.textContent = 'STEP INTO THE CIRCLE'; el.sub.textContent = ''; paintTop(); paintPosters();
    return G;
  },
};
