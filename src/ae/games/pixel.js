// ---------- PIXEL: pixel mechs on a neon grid. Every kill installs an upgrade. Land a kill as a TITAN and you win ----------
// The world is drawn small (about 288 pixels tall) into a render target and blown up with hard pixel edges, a little dither and
// a glitch when things explode: the TV shows real pixels, and the low resolution is also what keeps seven mechs smooth. One
// pixel of the game is always a whole number of the TV's (fit), or rows of them come out thicker than others and crawl.
// Mechs write a negative alpha (MECH): the post pass draws a dark line round them and a lit edge on top of them from it.
// Twin sticks on the phone: left walks, right aims, the guns fire by themselves (let go of the right stick and they aim at the
// closest mech). MK I SPARK > MK II TWIN > MK III SWARM (rockets) > MK IV LANCE (laser) > MK V TITAN (plasma). A kill as a
// TITAN wins; killing a TITAN is worth two upgrades. Blocks break and rebuild, cubes on the pads repair, shield and overclock,
// and red squares on the floor glitch a moment later. No physics engine: mechs are circles, the arena is a grid of cells.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from '../rng.js';
import { framer } from '../shot.js';

const PI = Math.PI, AX = 13, AZ = 7; // cells x -13..13, z -7..7 (each cell 1 unit, centred on whole numbers)
const ROMAN = ['I', 'II', 'III', 'IV', 'V'];
export const MK = [
  { name: 'SPARK', hp: 130, sp: 6.3, sc: 1.3, gun: { rate: 3.4, dmg: 11, n: 1 } },
  { name: 'TWIN', hp: 150, sp: 6.1, sc: 1.42, gun: { rate: 6, dmg: 9, n: 2 } },
  { name: 'SWARM', hp: 170, sp: 5.9, sc: 1.54, gun: { rate: 6, dmg: 9, n: 2 }, rocket: { every: 1.9, n: 2, dmg: 17 } },
  { name: 'LANCE', hp: 190, sp: 5.6, sc: 1.68, gun: { rate: 6.4, dmg: 9, n: 2 }, rocket: { every: 2, n: 2, dmg: 17 }, lance: { every: 1.5, dmg: 34, len: 18 } },
  { name: 'TITAN', hp: 280, sp: 5.1, sc: 1.9, gun: { rate: 5, dmg: 10, n: 2 }, rocket: { every: 2.2, n: 3, dmg: 17 }, orb: { every: 1.1, dmg: 30, r: 2.3 } },
];
const HUNT = 1.4; // what a hit on a TITAN counts, from anybody who is not one
const PICKS = { fix: { c: 0x3dff8a, word: 'REPAIR' }, shield: { c: 0x3ad8ff, word: 'SHIELD' }, over: { c: 0xffd23a, word: 'OVERCLOCK' } };
const VERBS = ['DELETED', 'FORMATTED', 'UNINSTALLED', 'BLUESCREENED', 'RECYCLED', 'DEFRAGGED', 'CTRL+ALT+DELETED', 'UNPLUGGED', 'FACTORY RESET', 'ZIPPED'];
// a quarter of the arena (col = |x|, row = |z|), mirrored four ways so every corner is the same. # breaks, P never does
const LAYOUTS = [
  ['................', '........#.......', '...##...........', '..........##....', '.....P..........', '...#.......#....', '...#...........#', '..........#....#', '................'],
  ['....#...........', '....#...........', '..........#.....', '..##......#.....', '.......P........', '...........##...', '...##...........', '.......#........', '................'],
  ['................', '................', '....###....#....', '..........#.....', '...#....P.......', '...#............', '..........###...', '.....#..........', '................'],
];
const SPAWNS = [[-12, -6], [12, 6], [12, -6], [-12, 6], [0, -6], [0, 6], [-12, 0], [12, 0]];
const PADS = [[0, 0], [-9, 0], [9, 0], [0, -4], [0, 4]];

// ---------- a 5×7 pixel font, drawn into small canvases the HUD blows up with hard edges ----------
const FONT = {
  A: [14, 17, 17, 31, 17, 17, 17], B: [30, 17, 17, 30, 17, 17, 30], C: [14, 17, 16, 16, 16, 17, 14], D: [30, 17, 17, 17, 17, 17, 30], E: [31, 16, 16, 30, 16, 16, 31], F: [31, 16, 16, 30, 16, 16, 16], G: [14, 17, 16, 23, 17, 17, 15],
  H: [17, 17, 17, 31, 17, 17, 17], I: [14, 4, 4, 4, 4, 4, 14], J: [7, 2, 2, 2, 2, 18, 12], K: [17, 18, 20, 24, 20, 18, 17], L: [16, 16, 16, 16, 16, 16, 31], M: [17, 27, 21, 21, 17, 17, 17], N: [17, 17, 25, 21, 19, 17, 17],
  O: [14, 17, 17, 17, 17, 17, 14], P: [30, 17, 17, 30, 16, 16, 16], Q: [14, 17, 17, 17, 21, 18, 13], R: [30, 17, 17, 30, 20, 18, 17], S: [15, 16, 16, 14, 1, 1, 30], T: [31, 4, 4, 4, 4, 4, 4], U: [17, 17, 17, 17, 17, 17, 14],
  V: [17, 17, 17, 17, 17, 10, 4], W: [17, 17, 17, 21, 21, 21, 10], X: [17, 17, 10, 4, 10, 17, 17], Y: [17, 17, 10, 4, 4, 4, 4], Z: [31, 1, 2, 4, 8, 16, 31],
  0: [14, 17, 19, 21, 25, 17, 14], 1: [4, 12, 4, 4, 4, 4, 14], 2: [14, 17, 1, 6, 8, 16, 31], 3: [30, 1, 1, 14, 1, 1, 30], 4: [2, 6, 10, 18, 31, 2, 2], 5: [31, 16, 30, 1, 1, 17, 14], 6: [6, 8, 16, 30, 17, 17, 14], 7: [31, 1, 2, 4, 8, 8, 8], 8: [14, 17, 17, 14, 17, 17, 14], 9: [14, 17, 17, 15, 1, 2, 12],
  ' ': [0, 0, 0, 0, 0, 0, 0], '!': [4, 4, 4, 4, 4, 0, 4], '?': [14, 17, 1, 2, 4, 0, 4], '.': [0, 0, 0, 0, 0, 12, 12], ',': [0, 0, 0, 0, 12, 4, 8], ':': [0, 12, 12, 0, 12, 12, 0], '-': [0, 0, 0, 31, 0, 0, 0], '+': [0, 4, 4, 31, 4, 4, 0],
  '/': [1, 1, 2, 4, 8, 16, 16], "'": [4, 4, 8, 0, 0, 0, 0], '>': [8, 4, 2, 1, 2, 4, 8], '<': [2, 4, 8, 16, 8, 4, 2], '#': [10, 10, 31, 10, 31, 10, 10], '&': [12, 18, 20, 8, 21, 18, 13], '%': [24, 25, 2, 4, 8, 19, 3], '*': [0, 21, 14, 31, 14, 21, 0],
  '=': [0, 0, 31, 0, 31, 0, 0], '(': [2, 4, 8, 8, 8, 4, 2], ')': [8, 4, 2, 2, 2, 4, 8], '♥': [0, 10, 31, 31, 14, 4, 0], '▸': [8, 12, 14, 15, 14, 12, 8], '█': [31, 31, 31, 31, 31, 31, 31], '^': [4, 10, 17, 0, 0, 0, 0], '·': [0, 0, 0, 12, 12, 0, 0],
};
// pixText([[text, colour], ...]) or pixText(text, colour): a canvas 8 px tall with a 1 px shadow
export function pixText(parts, color = '#fff', shadow = '#05060F') {
  if (typeof parts === 'string') parts = [[parts, color]];
  const chars = []; for (const [t, c] of parts) for (const ch of String(t).toUpperCase()) chars.push([ch, c]);
  const cv = document.createElement('canvas'); cv.width = Math.max(1, chars.length * 6); cv.height = 8; cv.className = 'px'; const x = cv.getContext('2d');
  for (const pass of [0, 1]) chars.forEach(([ch, c], i) => {
    const g = FONT[ch] || FONT['?']; x.fillStyle = pass ? c : shadow;
    for (let r = 0; r < 7; r++) for (let b = 0; b < 5; b++) if (g[r] & (16 >> b)) x.fillRect(i * 6 + b + (pass ? 0 : 1), r + (pass ? 0 : 1), 1, 1);
  });
  return cv;
}

// ---------- the post pass: pixels, a little dither, scan edges, glitch ----------
const POST_V = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const POST_F = `
varying vec2 vUv; uniform sampler2D tex; uniform vec2 res, size; uniform float glitch, time, flash, red;
float b2(vec2 a) { return fract(a.x / 2. + a.y * a.y * .75); }
float bayer(vec2 a) { return b2(.5 * a) * .25 + b2(a); }
float h1(float n) { return fract(sin(n) * 43758.5453); }
void main() {
  vec2 uv = vUv;
  float row = floor(uv.y * res.y / 5.), tick = floor(time * 24.);
  float g = h1(row * 13.1 + tick); if (glitch > 0.01 && g < glitch * .55) uv.x += (h1(row + tick * 3.7) - .5) * .09 * glitch;
  vec2 vp = floor(uv * res), one = 1. / size, px = (vp + .5) * one, ca = vec2(glitch * 1.6 * one.x, 0.); // (res: the picture in game pixels, size: the texture, rounded up)
  vec4 mid = texture2D(tex, px);
  vec3 c = vec3(texture2D(tex, px + ca).r, mid.g, texture2D(tex, px - ca).b);
  float up = texture2D(tex, px + vec2(0., one.y)).a;
  if (mid.a < 0.) { if (up >= 0.) c = c * 1.5 + .05; } // a mech's top edge catches the light
  else if (min(min(up, texture2D(tex, px - vec2(0., one.y)).a), min(texture2D(tex, px + vec2(one.x, 0.)).a, texture2D(tex, px - vec2(one.x, 0.)).a)) < 0.) c *= .1; // and everything right beside a mech goes dark
  c += vec3(flash) + vec3(red, 0., 0.) * .35;
  gl_FragColor = vec4(c, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  float d = bayer(vp) - .5;
  gl_FragColor.rgb = floor(gl_FragColor.rgb * 18. + d * .9 + .5) / 18.;
  vec2 f = fract(vUv * res); gl_FragColor.rgb *= 1. - .14 * smoothstep(.72, 1., f.y);
  vec2 q = vUv - .5; gl_FragColor.rgb *= 1. - dot(q, q) * .7;
}`;
const FLOOR_V = 'varying vec2 vP; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }';
const FLOOR_F = `
varying vec2 vP; uniform float time, hot; uniform vec4 rip[6]; uniform sampler2D lit;
void main() {
  vec2 id = floor(vP + .5), d = abs(vP - id); float e = max(d.x, d.y), fw = fwidth(vP.x) * .7; // a tile is centred on a whole number, like the blocks and the pads
  float inA = step(abs(vP.x), 13.5) * step(abs(vP.y), 7.5), line = smoothstep(.47 - fw, .5 - fw * .3, e), tile = 1. - smoothstep(.40, .43, e);
  vec3 lc = mix(vec3(0., .75, 1.), vec3(1., .12, .75), smoothstep(-15., 15., vP.x + sin(vP.y * .35 + time * .5) * 4.));
  lc = mix(lc, vec3(1., .12, .08), hot);
  vec3 base = mix(vec3(.005, .006, .016), vec3(.014, .018, .046) * (mod(id.x + id.y, 2.) < .5 ? 1. : 1.45), inA);
  float sweep = mod(time * 9., 60.) - 22., wave = .05 * smoothstep(2.2, 0., abs(id.x * .8 + id.y * .35 - sweep));
  for (int i = 0; i < 6; i++) { vec4 r = rip[i]; if (r.w <= 0.) continue; wave += .3 * r.w * smoothstep(1.2, 0., abs(length(id - r.xy) - r.z * 15.)) * max(0., 1. - r.z / 1.1); } // whole tiles light up as an explosion runs over them
  vec3 own = texture2D(lit, (id + vec2(13.5, 7.5)) / vec2(27., 15.)).rgb * 1.2;
  vec3 c = base + lc * (line * (.13 * inA + .02 * (1. - inA)) + tile * wave * inA) + own * (tile + line * .4) * inA;
  gl_FragColor = vec4(c, 1.);
}`;

// boxes with vertex colours, merged into one geometry: [w, h, d, x, y, z, colour, glowBoost]
function boxes(list) {
  const geos = list.map(([w, h, d, x, y, z, c, k = 1]) => {
    const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); g.deleteAttribute('uv');
    const n = g.attributes.position.count, a = new Float32Array(n * 3), col = new THREE.Color(c).multiplyScalar(k);
    for (let i = 0; i < n; i++) { a[i * 3] = col.r; a[i * 3 + 1] = col.g; a[i * 3 + 2] = col.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
  });
  const m = mergeGeometries(geos, false); geos.forEach(g => g.dispose()); return m;
}
// a mech at level k in colour C: { leg, body, glow } geometries (legs pivot at the hip; the upper body sits on the hip)
function mechParts(k, hex) {
  const C = new THREE.Color(hex), D = C.clone().multiplyScalar(0.42), G = C.clone().lerp(new THREE.Color(0xffffff), 0.35), M = 0x55607a, Lm = 0xa8b2c8, K = 0x222736, V = 0x7ffcff;
  const leg = [[0.24, 0.46, 0.3, 0, -0.22, 0, M], [0.3, 0.16, 0.36, 0, -0.48, 0.04, C], [0.22, 0.38, 0.26, 0, -0.7, -0.02, M], [0.36, 0.12, 0.54, 0, -0.89, 0.06, K]];
  if (k >= 2) leg.push([0.27, 0.3, 0.1, 0, -0.68, 0.15, C]);
  if (k >= 4) leg.push([0.4, 0.1, 0.2, 0, -0.84, -0.26, D]);
  const body = [[0.66, 0.2, 0.42, 0, 0.04, 0, K], [0.86, 0.56, 0.62, 0, 0.42, 0, C], [0.6, 0.3, 0.08, 0, 0.44, 0.33, D], [0.46, 0.3, 0.44, 0, 0.84, 0.04, M],
    [0.26, 0.26, 0.32, 0.56, 0.56, 0, D], [0.2, 0.2, 0.66, 0.6, 0.38, 0.22, K]];
  const glow = [[0.4, 0.09, 0.04, 0, 0.86, 0.27, V, 1.6], [0.12, 0.12, 0.04, 0.6, 0.38, 0.56, G, 1.8], [0.03, 0.06, 0.5, 0.44, 0.5, 0, G, 1.5], [0.03, 0.06, 0.5, -0.44, 0.5, 0, G, 1.5], [0.03, 0.3, 0.06, 0.44, 0.34, 0.2, G, 1.5], [0.03, 0.3, 0.06, -0.44, 0.34, -0.2, G, 1.5]];
  if (k === 0) body.push([0.24, 0.36, 0.42, -0.56, 0.38, 0.08, M], [0.26, 0.26, 0.32, -0.56, 0.56, 0, D]);
  if (k >= 1) { body.push([0.26, 0.26, 0.32, -0.56, 0.56, 0, D], [0.2, 0.2, 0.66, -0.6, 0.38, 0.22, K], [0.34, 0.12, 0.42, 0.58, 0.74, 0, C], [0.34, 0.12, 0.42, -0.58, 0.74, 0, C], [0.04, 0.32, 0.04, -0.16, 1.1, -0.1, Lm]); glow.push([0.12, 0.12, 0.04, -0.6, 0.38, 0.56, G, 1.8], [0.08, 0.08, 0.08, -0.16, 1.28, -0.1, G, 2]); }
  if (k >= 2) { body.push([0.62, 0.34, 0.34, 0, 0.86, -0.42, D]); for (const x of [-0.21, -0.07, 0.07, 0.21]) glow.push([0.1, 0.04, 0.1, x, 1.04, -0.42, G, 1.6]); }
  if (k >= 3) { body.push([0.24, 0.2, 0.3, 0.36, 0.98, -0.05, K], [0.12, 0.12, 1.0, 0.36, 0.98, 0.45, Lm], [0.06, 0.4, 0.36, 0.33, 0.9, -0.62, C], [0.06, 0.4, 0.36, -0.33, 0.9, -0.62, C]); glow.push([0.16, 0.16, 0.06, 0.36, 0.98, 0.96, G, 2], [0.2, 0.2, 0.04, 0, 0.44, 0.38, G, 1.8]); }
  if (k >= 4) { body.push([0.46, 0.18, 0.54, 0.64, 0.84, 0, C], [0.46, 0.18, 0.54, -0.64, 0.84, 0, C], [0.32, 0.32, 0.32, -0.4, 1.04, 0.08, K]); glow.push([0.08, 0.32, 0.08, 0.18, 1.08, 0.12, G, 2], [0.08, 0.32, 0.08, -0.18, 1.08, 0.12, G, 2], [0.22, 0.22, 0.2, -0.4, 1.04, 0.3, 0xff4ad8, 2.2], [0.08, 0.5, 0.04, 0, 0.5, -0.33, G, 1.8]); }
  return { leg: boxes(leg), body: boxes(body), glow: boxes(glow) };
}
const turnTo = (a, b, max) => { let d = b - a; d = Math.atan2(Math.sin(d), Math.cos(d)); return a + Math.max(-max, Math.min(max, d)); };
const angDiff = (a, b) => Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a)));
const pickOf = (a, r = Math.random) => a[Math.floor(r() * a.length)];
const WHITE = new THREE.Color(0xffffff);
const hexOf = c => '#' + new THREE.Color(c).getHexString();

export default {
  id: 'pixel', title: 'PIXEL', color: '#2BF5FF', phoneBg: '#05060F', music: 'pixel', musicVol: 0.42,
  tagline: 'Pixel mechs. One grid. Every kill is an upgrade.',
  tags: ['Mech brawl', 'Everyone for themselves', 'Win with a TITAN'],
  story: 'Somebody plugged the group chat into the mainframe and now you are all battle mechs made of pixels. Every kill installs an upgrade: twin guns, rockets, a laser lance, and at the top the TITAN. Land one kill as a TITAN and you are the champion of the motherboard.',
  how: ['Left stick walks. Right stick aims. The guns fire by themselves; let go of the right stick and they aim at the closest mech.', 'Every kill upgrades your mech, MK I up to MK V. Getting blown up costs nothing but a few seconds.', 'Land a kill as a MK V TITAN to win. Killing a TITAN is worth two upgrades.', 'Cubes on the pads: green repairs, blue shields, yellow overclocks. Red squares on the floor glitch a moment later: move.'],
  phone: 'Left stick: walk.\nRight stick: aim. It fires by itself.',
  drinks: 'Every time your mech blows up, drink 1 (3 at most). The champion hands out 3.',
  wins: 'First to land a kill as a MK V TITAN wins.',

  create(ctx) {
    const { players, hud, renderer } = ctx, TEST = ctx.test, L = ctx.quality.L();
    const TL = Math.max(15, ctx.opt('pxt', 240)), PH = Math.max(120, Math.min(720, ctx.opt('pxres', 288))), RESP = TEST ? 1 : 2.6;
    const rnd = rng(ctx.opt('seed', (Math.random() * 1e9) | 0));
    const own = [], keep = o => { own.push(o); return o; };
    if (!TEST) for (const [nm, f] of [['px-boom', 'kenney-scifi/explosionCrunch_000.ogg'], ['px-boom2', 'kenney-scifi/explosionCrunch_003.ogg'], ['px-big', 'kenney-scifi/lowFrequency_explosion_000.ogg'], ['px-hit', 'kenney-scifi/impactMetal_001.ogg'],
      ['px-up', 'kenney-jingles/jingles_NES03.ogg'], ['px-titan', 'kenney-jingles/jingles_NES09.ogg'], ['px-win', 'kenney-jingles/jingles_NES12.ogg'], ['px-glitch', 'kenney-interface/glitch_003.ogg'], ['px-glitch2', 'kenney-interface/glitch_001.ogg'],
      ['px-pick', 'kenney-interface/confirmation_004.ogg'], ['px-shield', 'kenney-scifi/forceField_000.ogg'], ['px-drop', 'kenney-scifi/impactMetal_000.ogg']]) ctx.sound(nm, f);
    const snd = (n, v = 1, r = 1, alt = 'thud') => ctx.sfx(ctx.hasSound(n) ? n : alt, v, r);

    // ----- two scenes: the world (drawn small) and the screen (one quad that blows the world up) -----
    const world = new THREE.Scene(); world.background = new THREE.Color(0x020309);
    const cam = new THREE.PerspectiveCamera(34, innerWidth / innerHeight, 1, 140);
    const CAM = new THREE.Vector3(0, 23.5, 17.6), LOOK = new THREE.Vector3(0, 0, 0.3), camAt = CAM.clone(), lookAt = LOOK.clone();
    const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const rt = keep(new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false }));
    const post = keep(new THREE.ShaderMaterial({ uniforms: { tex: { value: rt.texture }, res: { value: new THREE.Vector2(16, 16) }, size: { value: new THREE.Vector2(16, 16) }, glitch: { value: 0 }, time: { value: 0 }, flash: { value: 0 }, red: { value: 0 } }, vertexShader: POST_V, fragmentShader: POST_F, depthTest: false, depthWrite: false }));
    const quad = new THREE.Mesh(keep(new THREE.PlaneGeometry(2, 2)), post); quad.frustumCulled = false; scene.add(quad);
    let calls = 0;
    scene.onBeforeRender = r => { const t0 = r.getRenderTarget(); r.setRenderTarget(rt); r.render(world, cam); calls = r.info.render.calls; r.setRenderTarget(t0); };
    quad.onAfterRender = r => { r.info.render.calls += calls; }; // so the stats meter and the tests count the world too
    let W = innerWidth, H = innerHeight, scale = 4, hudPx = 4, far = 30; const buf = new THREE.Vector2(), DIR = new THREE.Vector3(0, 21, 17.2).normalize();
    function fit(w, h) {
      W = w; H = h; renderer.getDrawingBufferSize(buf); scale = Math.max(1, Math.round(buf.y / PH)); const pw = Math.ceil(buf.x / scale), ph = Math.ceil(buf.y / scale);
      rt.setSize(pw, ph); post.uniforms.size.value.set(pw, ph); post.uniforms.res.value.set(buf.x / scale, buf.y / scale);
      cam.aspect = w / h; cam.updateProjectionMatrix();
      // back the camera off along its line until the whole arena fits, with the top strip of the screen left for the HUD
      const v = new THREE.Vector3(), pts = [[-AX - 1, AZ + 1], [AX + 1, AZ + 1], [-AX - 1, -AZ - 1], [AX + 1, -AZ - 1]];
      for (let d = 14; d < 80; d += 0.25) { cam.position.copy(LOOK).addScaledVector(DIR, d); cam.lookAt(LOOK); cam.updateMatrixWorld(); if (pts.every(([x, z]) => { v.set(x, 0.6, z).project(cam); return Math.abs(v.x) < 0.985 && v.y < 0.7 && v.y > -0.985; })) { CAM.copy(cam.position); far = d; break; } }
      const dpr = window.devicePixelRatio || 1; hudPx = Math.max(1, Math.round(h / 288 * dpr)) / dpr; hud.style.setProperty('--px', hudPx + 'px'); boardSig = ''; // the HUD's pixels are whole ones too
    }
    // the biggest whole pixel, up to the HUD's own, at which `units` font pixels fit into `room` px
    const pxFor = (units, room) => { const dpr = window.devicePixelRatio || 1; const q = room / units * dpr; return Math.min(hudPx, (q >= 2 ? Math.floor(q) : Math.max(1, Math.floor(q * 4) / 4)) / dpr); };
    let boardSig = '';

    // ----- light -----
    world.add(new THREE.HemisphereLight(0x9aacff, 0x3a1440, 1.35));
    const sun = new THREE.DirectionalLight(0xfff0f8, 1.6); sun.position.set(-6, 14, 9); world.add(sun);

    // ----- the floor: a procedural grid that ripples out from every explosion -----
    const rip = Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, 9, 0)); let ripI = 0;
    // the light in each tile: a mech lights the ones it stands on in its own color, an explosion the ones around it, and it fades
    const NX = 2 * AX + 1, NZ = 2 * AZ + 1, lit = new Float32Array(NX * NZ * 3), litB = new Uint8Array(NX * NZ * 4).fill(255), litT = keep(new THREE.DataTexture(litB, NX, NZ)); litT.magFilter = litT.minFilter = THREE.NearestFilter;
    const light = (x, z, r, c, k) => { for (let cz = Math.max(-AZ, Math.round(z - r)); cz <= Math.min(AZ, Math.round(z + r)); cz++) for (let cx = Math.max(-AX, Math.round(x - r)); cx <= Math.min(AX, Math.round(x + r)); cx++) { const d = Math.hypot(cx - x, cz - z); if (d > r + 0.3) continue; const i = ((cz + AZ) * NX + cx + AX) * 3, q = k * (1 - d / (r + 0.9)); lit[i] = Math.max(lit[i], c.r * q); lit[i + 1] = Math.max(lit[i + 1], c.g * q); lit[i + 2] = Math.max(lit[i + 2], c.b * q); } };
    function fadeLit(dt) { const k = Math.exp(-dt * 2.6); for (let i = 0, j = 0; i < lit.length; i += 3, j += 4) for (let q = 0; q < 3; q++) { const v = lit[i + q] *= k; litB[j + q] = v >= 1 ? 255 : v * 255; } litT.needsUpdate = true; }
    const floorM = keep(new THREE.ShaderMaterial({ uniforms: { time: { value: 0 }, hot: { value: 0 }, rip: { value: rip }, lit: { value: litT } }, vertexShader: FLOOR_V, fragmentShader: FLOOR_F }));
    const floor = new THREE.Mesh(keep(new THREE.PlaneGeometry(140, 90)), floorM); floor.rotation.x = -PI / 2; world.add(floor);
    const ripple = (x, z, s = 1) => { const r = rip[ripI++ % rip.length]; r.set(x, z, 0, s); };

    // ----- the city past the walls, the walls, the pylons (all static: a few merged meshes) -----
    const bodyMat = keep(new THREE.MeshLambertMaterial({ vertexColors: true })), glowMat = keep(new THREE.MeshBasicMaterial({ vertexColors: true }));
    const MECH = sh => { sh.fragmentShader = sh.fragmentShader.replace(/}\s*$/, '  gl_FragColor.a = -8.;\n}'); }, mechGlow = keep(new THREE.MeshBasicMaterial({ vertexColors: true })); mechGlow.onBeforeCompile = MECH;
    {
      const dark = [], win = [], NEON = [0x2bf5ff, 0xff3ad8, 0xffd23a, 0x7a5cff, 0x3dff8a];
      const tower = (x, z, w, d, h) => {
        dark.push([w, h, d, x, h / 2, z, rnd() < 0.5 ? 0x1a2146 : 0x261f4c]);
        const c = pickOf(NEON, rnd), rows = Math.floor(h / 0.9);
        for (let r = 1; r < rows; r++) for (let q = 0; q < Math.floor(w / 0.7); q++) if (rnd() < 0.35) win.push([0.28, 0.22, 0.04, x - w / 2 + 0.4 + q * 0.7, r * 0.9, z + d / 2 + 0.02, rnd() < 0.7 ? 0xffe9b0 : c, 0.7 + rnd() * 0.8]);
        if (rnd() < 0.5) win.push([w * 0.8, 0.14, 0.06, x, h - 0.3, z + d / 2 + 0.04, c, 2]);
      };
      for (let x = -40; x < 40; x += 2.6 + rnd() * 1.6) tower(x, -AZ - 4.5 - rnd() * 6, 2 + rnd() * 1.4, 2 + rnd() * 1.5, 3 + rnd() * 9);
      for (const s of [-1, 1]) for (let z = -12; z < 14; z += 2.8 + rnd()) tower(s * (AX + 4.5 + rnd() * 4), z, 2 + rnd(), 2 + rnd(), 2 + rnd() * 5);
      // the wall round the grid: dark rail, a neon strip on top
      for (const [w, d, x, z] of [[2 * AX + 2.5, 0.5, 0, -AZ - 0.75], [2 * AX + 2.5, 0.5, 0, AZ + 0.75], [0.5, 2 * AZ + 2, -AX - 0.75, 0], [0.5, 2 * AZ + 2, AX + 0.75, 0]]) { dark.push([w, 0.55, d, x, 0.27, z, 0x161a2e]); win.push([w > d ? w : w * 0.5, 0.08, d > w ? d : d * 0.5, x, 0.58, z, x < 0 || z < 0 ? 0x2bf5ff : 0xff3ad8, 1.6]); }
      const st = new THREE.Group(); st.add(new THREE.Mesh(keep(boxes(dark)), bodyMat), new THREE.Mesh(keep(boxes(win)), glowMat)); world.add(st);
    }
    // ----- the blocks (break, then rebuild) and the pylons (never break) -----
    const cells = new Array((2 * AX + 1) * (2 * AZ + 1)).fill(null), ci = (x, z) => (z + AZ) * (2 * AX + 1) + (x + AX);
    const cellAt = (x, z) => { const cx = Math.round(x), cz = Math.round(z); return cx < -AX || cx > AX || cz < -AZ || cz > AZ ? null : cells[ci(cx, cz)]; };
    const blocks = [], pylons = [];
    {
      const lay = LAYOUTS[Math.floor(rnd() * LAYOUTS.length)];
      for (let r = 0; r < lay.length; r++) for (let c = 0; c < lay[r].length; c++) {
        const ch = lay[r][c]; if (ch === '.') continue;
        for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
          const x = c * sx, z = r * sz; if (x < -AX || x > AX || z < -AZ || z > AZ || cells[ci(x, z)]) continue;
          if ([...SPAWNS, ...PADS].some(([a, b]) => Math.abs(a - x) + Math.abs(b - z) < 1.5)) continue; // spawns and pads stay open
          const b = { x, z, hard: ch === 'P', hp: 50, up: 1, down: 0, i: -1 }; cells[ci(x, z)] = b; (b.hard ? pylons : blocks).push(b);
        }
      }
    }
    const tileTex = (() => { // one picture for a block's sides (left half) and its top (right half), 16 px each, drawn twice: the paint, and what glows
      const mk = glow => {
        const c = document.createElement('canvas'); c.width = 32; c.height = 16; const x = c.getContext('2d'), R = (col, ...a) => { x.fillStyle = col; x.fillRect(...a); };
        R(glow ? '#000' : '#26305c', 0, 0, 16, 16); R(glow ? '#000' : '#5a6cb4', 16, 0, 16, 16);
        if (glow) { R('#1fb6cc', 0, 0, 16, 2); R('#0f6878', 5, 8, 6, 2); R('#1fb6cc', 21, 5, 6, 6); R('#000', 22, 6, 4, 4); R('#ff4ad8', 23, 7, 2, 2); }
        else { R('#1a2144', 0, 14, 16, 2); R('#1a2144', 0, 2, 1, 14); R('#1a2144', 15, 2, 1, 14); R('#323f78', 3, 5, 10, 7); R('#8a9ce6', 16, 0, 16, 1); R('#8a9ce6', 16, 0, 1, 16); R('#3c4a88', 31, 0, 1, 16); R('#3c4a88', 16, 15, 16, 1); R('#46559a', 19, 3, 10, 10); }
        const t = keep(new THREE.CanvasTexture(c)); t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace; return t;
      };
      return [mk(false), mk(true)];
    })();
    const blockM = keep(new THREE.MeshLambertMaterial({ map: tileTex[0], emissiveMap: tileTex[1], emissive: 0xffffff, emissiveIntensity: 0.9 }));
    const blockG = keep(new THREE.BoxGeometry(0.96, 1.1, 0.96)); blockG.translate(0, 0.55, 0);
    { const uv = blockG.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 0.5 + (i >= 8 && i < 12 ? 0.5 : 0)); } // (a box's third face is its top)
    const blockI = new THREE.InstancedMesh(blockG, blockM, Math.max(1, blocks.length)); blockI.frustumCulled = false; world.add(blockI);
    blocks.forEach((b, i) => { b.i = i; blockI.setColorAt(i, new THREE.Color(0xffffff)); });
    {
      const dark = [], lit = [];
      for (const p of pylons) { dark.push([0.9, 2.6, 0.9, p.x, 1.3, p.z, 0x3a3f6e], [1.1, 0.2, 1.1, p.x, 0.1, p.z, 0x22264a]); for (const y of [0.7, 1.4, 2.1]) lit.push([0.96, 0.08, 0.96, p.x, y, p.z, 0xff3ad8, 1.8]); lit.push([0.3, 0.3, 0.3, p.x, 2.75, p.z, 0x2bf5ff, 2.4]); }
      if (dark.length) world.add(new THREE.Mesh(keep(boxes(dark)), bodyMat), new THREE.Mesh(keep(boxes(lit)), glowMat));
    }
    function paintBlock(b, t = 0) {
      const m = new THREE.Matrix4(), gone = b.up <= 0 && b.down > 1.5, w = gone ? 0 : 1 + t * 0.06; // (a broken block's tile shows on the floor again a moment before it comes back)
      m.makeScale(w, Math.max(0.02, b.up), w); m.setPosition(b.x, 0, b.z); blockI.setMatrixAt(b.i, m);
      const hurt = 1 - Math.max(0, b.hp) / 50; blockI.setColorAt(b.i, new THREE.Color(1, 1 - hurt * 0.55, 1 - hurt * 0.75));
      blockI.instanceMatrix.needsUpdate = true; if (blockI.instanceColor) blockI.instanceColor.needsUpdate = true;
    }
    blocks.forEach(b => paintBlock(b));

    // ----- pools of instanced bits: bullets, rockets, orbs, glowing particles, lit debris, beams, shields, pickups, shadows -----
    const pool = (geo, mat, n) => { const m = new THREE.InstancedMesh(keep(geo), keep(mat), n); m.frustumCulled = false; m.count = 0; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.setColorAt(0, new THREE.Color()); world.add(m); return m; };
    const add = { blending: THREE.AdditiveBlending, transparent: true, depthWrite: false };
    const bulletI = pool(new THREE.BoxGeometry(0.24, 0.24, 0.9), new THREE.MeshBasicMaterial(), 320);
    const rocketI = pool(new THREE.BoxGeometry(0.17, 0.17, 0.46), new THREE.MeshBasicMaterial(), 60);
    const orbI = pool(new THREE.IcosahedronGeometry(0.42, 0), new THREE.MeshBasicMaterial(), 24);
    const glowI = pool(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ ...add }), Math.round(900 * Math.max(0.6, L.draw)));
    const debI = pool(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), 420);
    const beamI = pool(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ ...add }), 40);
    const shieldI = pool(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial({ ...add, wireframe: true, opacity: 0.55 }), 12);
    const pickI = pool(new THREE.OctahedronGeometry(0.36), new THREE.MeshBasicMaterial(), 8);
    const shadowI = pool(new THREE.CircleGeometry(0.6, 8).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.6, depthWrite: false }), 12);
    const ringI = pool(new THREE.RingGeometry(0.62, 0.78, 8).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ ...add }), 12);
    const warnI = pool(new THREE.PlaneGeometry(0.94, 0.94).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ ...add }), 64);
    { const pads = []; for (const [x, z] of PADS) if (!cellAt(x, z)) pads.push([1.1, 0.06, 1.1, x, 0.03, z, 0x1e2440], [0.9, 0.07, 0.12, x, 0.04, z - 0.5, 0x2bf5ff, 1.2], [0.9, 0.07, 0.12, x, 0.04, z + 0.5, 0x2bf5ff, 1.2]); if (pads.length) world.add(new THREE.Mesh(keep(boxes(pads)), glowMat)); }
    const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color(), _k = new THREE.Color();
    function putY(mesh, i, x, y, z, sx, sy, sz, ry, col) { // a scaled box turned about y: set straight into the matrix
      const c = Math.cos(ry), s = Math.sin(ry), e = _m.elements;
      e[0] = c * sx; e[1] = 0; e[2] = -s * sx; e[3] = 0; e[4] = 0; e[5] = sy; e[6] = 0; e[7] = 0; e[8] = s * sz; e[9] = 0; e[10] = c * sz; e[11] = 0; e[12] = x; e[13] = y; e[14] = z; e[15] = 1;
      mesh.setMatrixAt(i, _m); if (col !== undefined) mesh.setColorAt(i, col.isColor ? col : _c.set(col));
    }

    // ----- the mechs -----
    const nameOf = s => s.name;
    const DRONES = players.length < 2 ? 2 : 0; // one player alone gets two practice drones
    const M = [...players.map(seat => ({ seat, name: nameOf(seat), hex: ctx.color(seat) })), ...Array.from({ length: DRONES }, (_, i) => ({ seat: null, name: 'DRONE ' + (i + 1), hex: '#8A93A6' }))].map((o, i) => {
      const root = new THREE.Group(), legs = new THREE.Group(), upper = new THREE.Group(), mat = keep(new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x000000 })); mat.onBeforeCompile = MECH;
      const legL = new THREE.Mesh(undefined, mat), legR = new THREE.Mesh(undefined, mat), body = new THREE.Mesh(undefined, mat), glow = new THREE.Mesh(undefined, mechGlow);
      legL.position.set(-0.28, 0.95, 0); legR.position.set(0.28, 0.95, 0); legs.add(legL, legR); upper.position.y = 0.95; upper.add(body, glow); root.add(legs, upper); world.add(root);
      const m = { i, seat: o.seat, name: o.name, hex: o.hex, col: new THREE.Color(o.hex), root, legs, upper, legL, legR, body, glow, mat, geo: null,
        x: 0, z: 0, y: 0, vx: 0, vz: 0, kx: 0, kz: 0, legH: 0, aimH: 0, k: 0, hp: 100, kills: 0, deaths: 0, titanKills: 0, alive: false, resp: 0, drop: 0, inv: 0,
        gunT: 0, gunSide: 0, rocketT: 1, lanceT: 1, orbT: 1, charge: 0, flash: 0, shield: 0, shieldT: 0, over: 0, stride: 0, step: 0, lastBy: null, lastT: -9, pop: 0, best: 0, botA: rnd() * 9, botT: 0, stuck: 0, lx: 0, lz: 0, hitBuzz: 0, tag: null, tgt: null, idle: 0, why: '', tagX: 0, tagY: 0, tagUp: 0 };
      setMk(m, 0); return m;
    });
    function setMk(m, k) {
      m.k = k; const S = MK[k]; if (m.geo) for (const g of Object.values(m.geo)) g.dispose();
      m.geo = mechParts(k, m.hex); m.legL.geometry = m.geo.leg; m.legR.geometry = m.geo.leg; m.body.geometry = m.geo.body; m.glow.geometry = m.geo.glow;
      m.root.scale.setScalar(S.sc); m.max = S.hp; m.r = Math.min(0.72, 0.4 * S.sc);
    }

    // ----- HUD: pixel text everywhere -----
    hud.innerHTML = `<div class="px-frame"></div><div class="px-tags"></div><div class="px-top"><div class="px-clock"></div><div class="px-rule"></div></div><div class="px-board"></div><div class="px-feed"></div><div class="px-shout"></div>`;
    const el = { tags: hud.querySelector('.px-tags'), clock: hud.querySelector('.px-clock'), rule: hud.querySelector('.px-rule'), board: hud.querySelector('.px-board'), feed: hud.querySelector('.px-feed'), shout: hud.querySelector('.px-shout') };
    // the line under the clock: how to win, for the first seconds of the fight, and then who is one kill away from it
    let ruleSig = null;
    function rule() {
      const t = phase === 'over' ? [] : M.filter(m => m.k === 4), sig = t.length ? t.map(m => m.i).join() : phase === 'intro' || TL - left < 14 ? 'how' : ''; if (sig === ruleSig) return; ruleSig = sig; el.rule.innerHTML = '';
      if (sig === 'how') el.rule.append(pixText([['FIRST KILL AS A ', '#8A93C8'], ['TITAN', '#FF4AD8'], [' WINS', '#8A93C8']]));
      else if (sig) el.rule.append(pixText(t.length > 1 ? [[t.length + ' TITANS', '#FF4AD8'], [' ONE KILL FROM WINNING', '#EAF6FF']] : [[t[0].name, t[0].hex], [' IS ONE KILL FROM WINNING', '#EAF6FF']]));
    }
    for (const m of M) {
      const t = document.createElement('div'); t.className = 'px-tag'; t.style.setProperty('--pc', m.hex);
      t.innerHTML = '<div class="nm"></div><div class="hp"><i></i><s></s></div>'; el.tags.append(t);
      m.tag = t; m.tagHp = t.querySelector('.hp i'); m.tagSh = t.querySelector('.hp s'); m.tagMk = null; m.tagK = -1;
    }
    function paintTag(m) {
      if (m.tagK === m.k && m.tagT === (phase === 'over' && m === champ)) return; m.tagK = m.k; m.tagT = phase === 'over' && m === champ;
      const nm = m.tag.querySelector('.nm'); nm.innerHTML = ''; nm.append(pixText(m.k === 4 ? [['^', '#FFD23A'], [m.name, m.hex], [' V', '#FF4AD8']] : [[m.name, m.hex], [' ' + ROMAN[m.k], '#CFE9FF']]));
      m.tag.classList.toggle('titan', m.k === 4);
    }
    function board() {
      const order = M, sig = order.map(m => `${m.i}${m.alive ? 1 : 0}${m.k}:${m.kills}`).join();
      if (sig === boardSig) return; boardSig = sig; el.board.innerHTML = '';
      el.board.style.setProperty('--px', pxFor(M.reduce((a, m) => a + Math.max(m.name.length * 6, 34) + 9, 0), W * 0.98) + 'px'); // seven long names still fit
      for (const m of order) {
        const r = document.createElement('div'); r.className = 'row' + (m.alive ? '' : ' dead') + (m.k === 4 ? ' titan' : ''); r.style.setProperty('--pc', m.hex);
        const pips = document.createElement('span'); pips.className = 'pips'; for (let k = 0; k < 5; k++) { const p = document.createElement('i'); if (k <= m.k) p.className = k === 4 ? 'on t' : 'on'; pips.append(p); }
        const top = document.createElement('div'); top.className = 'top'; top.append(pixText(m.name, m.hex));
        const bot = document.createElement('div'); bot.className = 'bot'; bot.append(pips, pixText(String(m.kills), '#FFFFFF')); r.append(top, bot); el.board.append(r);
      }
    }
    let clockS = -1;
    function clock(s) { s = Math.max(0, Math.ceil(s)); if (s === clockS) return; clockS = s; el.clock.innerHTML = ''; el.clock.append(pixText(`${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`, s <= 30 ? '#FF4A3D' : '#EAF6FF')); el.clock.classList.toggle('hot', s <= 30); }
    const feedLines = [];
    function feed(parts) { const c = pixText(parts); const d = document.createElement('div'); d.className = 'ln'; d.append(c); d.style.setProperty('--px', pxFor(c.width + 14, W / 2 - hudPx * 34) + 'px'); el.feed.prepend(d); feedLines.unshift({ d, t: 6 }); while (feedLines.length > 2) feedLines.pop().d.remove(); }
    let shoutT = 0;
    function shout(big, small = '', secs = 2, color = '#2BF5FF', huge = false) {
      el.shout.innerHTML = ''; el.shout.classList.toggle('huge', huge); const over = phase === 'over';
      const line = (t, c, k, cls) => { const e = pixText(t, c); e.classList.add(cls); e.style.height = pxFor(e.width * k, W * 0.94) * k * 8 + 'px'; el.shout.append(e); };
      line(big, color, huge || over ? 4 : 2, 'big'); if (small) line(small, '#EAF6FF', 1, 'small');
      el.shout.classList.remove('on'); void el.shout.offsetWidth; el.shout.classList.add('on'); hud.classList.add('px-loud'); shoutT = TEST ? Math.min(secs, 1) : secs;
    }
    const floaters = [];
    function floatText(m, parts, secs = 1.6) { const d = document.createElement('div'); d.className = 'px-float'; const c = pixText(parts); d.append(c); el.tags.append(d); floaters.push({ d, w: c.width, m, t: secs, max: secs }); }

    // ----- effects -----
    const spare = []; // (a bit that has burnt out is used again)
    const P = []; // glowing bits and lit debris: { lit, x, y, z, vx, vy, vz, g, life, max, s, c, spin }
    const cap = { glow: glowI.instanceMatrix.count, lit: debI.instanceMatrix.count }; let nGlow = 0, nLit = 0;
    function bit(lit, x, y, z, vx, vy, vz, s, life, color, g = 14) {
      if (lit ? nLit >= cap.lit : nGlow >= cap.glow) return; lit ? nLit++ : nGlow++;
      const p = spare.pop() || { c: new THREE.Color() }; p.lit = lit; p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.g = g; p.life = p.max = life; p.s = s; p.rx = rnd() * 6; p.ry = rnd() * 6; p.sp = (rnd() - 0.5) * 14;
      if (color.isColor) p.c.copy(color); else p.c.set(color); P.push(p);
    }
    function sparks(x, y, z, color, n, sp = 5, s = 0.1, g = 10) { for (let i = 0; i < n; i++) { const a = rnd() * PI * 2, u = rnd() * 0.9 + 0.1; bit(false, x, y, z, Math.cos(a) * sp * u, rnd() * sp * 0.8, Math.sin(a) * sp * u, s * (0.6 + rnd() * 0.8), 0.25 + rnd() * 0.35, color, g); } }
    let shake = 0, glitchK = 0, flashK = 0, redK = 0;
    function boom(x, z, r, color, big = false) {
      sparks(x, 0.8, z, color, big ? 40 : 18, big ? 9 : 6, big ? 0.22 : 0.14);
      sparks(x, 0.8, z, 0xffffff, big ? 16 : 6, big ? 6 : 4, 0.2);
      for (let i = 0; i < (big ? 10 : 4); i++) bit(false, x + (rnd() - 0.5) * r, 0.4 + rnd() * 0.6, z + (rnd() - 0.5) * r, (rnd() - 0.5) * 1.5, 1 + rnd() * 1.5, (rnd() - 0.5) * 1.5, (big ? 0.8 : 0.5) + rnd() * 0.4, 0.5 + rnd() * 0.4, 0x5a3a70, -1);
      beams.push({ k: 'flash', x, z, y: 0.7, life: 0.12, max: 0.12, s: r * 0.75, c: new THREE.Color(color).lerp(WHITE, 0.35) });
      ripple(x, z, big ? 1.4 : 0.7); light(x, z, big ? 2.6 : 1.4, _k.set(color), big ? 1 : 0.6); shake = Math.max(shake, big ? 0.55 : 0.18); if (big) glitchK = Math.max(glitchK, 0.6);
    }
    const beams = []; // { k: 'lance' | 'aim' | 'zap' | 'flash', ... }

    // ----- the game state -----
    let stopT = 0, firstBlood = false, T = 0, phase = 'intro', pt = TEST ? 1 : 3.4, left = TL, champ = null, finale = false, introStep = 0, hazT = TEST ? 999 : 40, pickT = TEST ? 999 : 6, sndShot = 0;
    const shots = [], picks = [], hazards = [];
    const G = { scene, camera, done: false, results: [], headline: '', M, blocks, pylons, shots, picks, hazards, MK,
      get phase() { return phase; }, get left() { return left; }, get champ() { return champ; }, get calls() { return calls; }, get px() { return [rt.width, rt.height, scale, buf.y]; } };

    // kills needed for MK II, III, IV, V: more friends, a longer ladder (a crowd makes kills fast)
    const NEED = [0, ...(ctx.opt('pxneed', 0) ? [1, 2, 3, 4].map(k => k * ctx.opt('pxneed', 1)) : M.length <= 3 ? [1, 3, 5, 7] : M.length <= 5 ? [2, 4, 7, 10] : [2, 5, 9, 13])];
    const mkFor = kills => { let k = 0; while (k < 4 && kills >= NEED[k + 1]) k++; return k; };
    G.NEED = NEED;
    const enemies = m => M.filter(o => o !== m && o.alive && o.drop <= 0);
    // what stands between two spots: 0 nothing, 1 a block (it breaks), 2 a pylon (it never does)
    function between(ax, az, bx, bz) { const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.4); let w = 0; for (let i = 1; i < n; i++) { const b = cellAt(ax + (bx - ax) * i / n, az + (bz - az) * i / n); if (b && b.hard) return 2; if (b && b.up > 0.5) w = 1; } return w; }
    // the closest mech, as the guns see it: one behind a pylon or a block counts as farther away, a TITAN as closer, and the one
    // being shot at already keeps the aim unless another is clearly closer
    function nearest(m, range, cone = null, dir = 0) {
      let best = null, bd = 1e9;
      for (const o of M) {
        if (o === m || !o.alive || o.drop > 0) continue; const real = Math.hypot(o.x - m.x, o.z - m.z); if (real >= range) continue; if (cone != null && angDiff(dir, Math.atan2(o.x - m.x, o.z - m.z)) > cone) continue;
        const d = real * (o.k === 4 && m.k < 4 ? 0.7 : 1) * (o === m.tgt ? 0.85 : 1) * [1, 1.2, 2][between(m.x, m.z, o.x, o.z)]; if (d < bd) { bd = d; best = o; }
      }
      return best;
    }
    // where to point to hit a mech that keeps walking (k: how much of its walk the aim allows for)
    const leadTo = (m, o, k) => { const t = Math.hypot(o.x - m.x, o.z - m.z) / 26 * k; return Math.atan2(o.x + o.vx * t - m.x, o.z + o.vz * t - m.z); };
    const screenTwo = m => m.seat && ctx.screen(m.seat, { kind: 'two', hint: 'Walk', hint2: 'Aim (fires by itself)' });
    const status = m => m.seat && ctx.status(m.seat, { msg: !m.alive && phase === 'fight' && m.deaths ? `REBOOTING · ${m.why}` : m.k === 4 ? `TITAN · ONE KILL WINS` : `MK ${ROMAN[m.k]} ${MK[m.k].name} · ${NEED[m.k + 1] - m.kills} TO MK ${ROMAN[m.k + 1]}` });
    function spawnSpot(m) {
      let best = SPAWNS[0], bd = -1;
      for (const s of SPAWNS) { if (cellAt(s[0], s[1])) continue; let d = 99; for (const o of M) if (o !== m && (o.alive || o.drop > 0)) d = Math.min(d, Math.hypot(o.x - s[0], o.z - s[1])); d += rnd() * 3; if (d > bd) { bd = d; best = s; } }
      return best;
    }
    function spawn(m, at) {
      const [x, z] = at || spawnSpot(m); Object.assign(m, { x, z, vx: 0, vz: 0, kx: 0, kz: 0, alive: true, hp: m.max, drop: TEST ? 0.2 : 0.6, y: 14, inv: 1.8, charge: 0, shield: 0, over: 0, gunT: 0.3, rocketT: 1.2, lanceT: 1.2, orbT: 1.2, lastBy: null });
      m.legH = m.aimH = Math.atan2(-x, -z); m.root.visible = true; screenTwo(m); status(m);
      if (phase === 'fight' && (m.dry || 0) >= 3) { m.shield = 70; m.shieldT = 9; m.dry = 0; m.firewall = true; } // three deaths without a kill: you come back with a FIREWALL
    }
    function land(m) {
      if (m.firewall) { m.firewall = false; floatText(m, [['FIREWALL UP', '#3AD8FF']], 1.4); snd('px-shield', 0.5); }
      m.drop = 0; m.y = 0; ripple(m.x, m.z, 0.8 + m.k * 0.15); sparks(m.x, 0.15, m.z, m.col, 14, 4, 0.12); shake = Math.max(shake, 0.12 + m.k * 0.05); snd('px-drop', 0.5, 0.8 + rnd() * 0.3);
      for (const o of enemies(m)) { const d = Math.hypot(o.x - m.x, o.z - m.z); if (d < 1.6 && d > 0.01) { o.kx += (o.x - m.x) / d * 7; o.kz += (o.z - m.z) / d * 7; } } // landing on someone shoves them
    }

    function hurt(m, dmg, by, x, z) {
      if (!m.alive || m.drop > 0 || phase === 'over') return;
      if (m.inv > 0) { sparks(x, 1, z, 0xffffff, 2, 2, 0.08); return; }
      if (m.k === 4 && by && by.k < 4) dmg *= HUNT; // a TITAN is one kill from winning: the rest can bring it down
      if (m.shield > 0) { const a = Math.min(m.shield, dmg); m.shield -= a; dmg -= a; sparks(x, 1, z, 0x3ad8ff, 3, 3, 0.1); if (m.shield <= 0) { snd('px-glitch2', 0.5); sparks(m.x, 1, m.z, 0x3ad8ff, 16, 5, 0.14); } if (dmg <= 0) return; }
      m.hp -= dmg; m.flash = 0.06; if (by && by !== m) { m.lastBy = by; m.lastT = T; }
      sparks(x, 1 + rnd() * 0.5, z, m.col, 3, 4, 0.1);
      if (m.seat && (m.hitBuzz -= 1) < 0) { ctx.vibrate(m.seat, 40); m.hitBuzz = 3; }
      if (m.hp <= 0) die(m, by && by !== m ? by : null);
    }
    function die(m, by, how = '') {
      m.alive = false; m.deaths++; m.dry = (m.dry || 0) + 1; m.streak = 0; m.resp = RESP; m.root.visible = false; m.charge = 0; m.shield = 0;
      // the mech falls apart into its own pixels
      const sc = MK[m.k].sc, bits = Math.round((26 + m.k * 8) * Math.max(0.6, L.draw));
      for (let i = 0; i < bits; i++) { const a = rnd() * PI * 2, sp = 3 + rnd() * 6; bit(true, m.x + (rnd() - 0.5) * 0.6 * sc, 0.4 + rnd() * 1.4 * sc, m.z + (rnd() - 0.5) * 0.6 * sc, Math.cos(a) * sp, 4 + rnd() * 7, Math.sin(a) * sp, (0.14 + rnd() * 0.16) * sc, 1.4 + rnd() * 1.2, rnd() < 0.55 ? m.col : rnd() < 0.5 ? 0x3a4152 : 0x14161d, 18); }
      boom(m.x, m.z, 1.6 * sc, m.col, true); if (phase === 'fight') stopT = 0.07; snd(rnd() < 0.5 ? 'px-boom' : 'px-boom2', 0.9, 0.9 + rnd() * 0.2); snd('px-glitch', 0.35); flashK = Math.max(flashK, 0.22);
      m.why = by ? `${by.name} ${pickOf(VERBS)} YOU` : how || 'THE GRID ATE YOU';
      if (m.seat && phase !== 'over') { ctx.vibrate(m.seat, 400); ctx.screen(m.seat, { kind: 'two', hint: 'REBOOTING…', hint2: 'No upgrade lost' }); status(m); } // the two sticks stay: a thumb that rests on one steers again the moment the mech is back
      const killer = by; // (a dead killer still gets the kill: a rocket in the air)
      if (killer) {
        const wasTitan = killer.k === 4, slay = m.k === 4;
        killer.kills += slay ? 2 : 1; if (slay) killer.titanKills++; killer.dry = 0;
        killer.streak = T - (killer.lastKill ?? -9) < 3.5 ? (killer.streak || 1) + 1 : 1; killer.lastKill = T;
        if (!firstBlood) { firstBlood = true; floatText(killer, [['FIRST BLOOD', '#FF4A3D']], 1.6); }
        else if (killer.streak >= 2) { const w = ['', '', 'DOUBLE DELETE', 'TRIPLE DELETE', 'SYSTEM PURGE'][Math.min(4, killer.streak)]; floatText(killer, [[w + '!', '#FF4AD8']], 1.6); feed([[killer.name, killer.hex], [' ' + w, '#FF4AD8']]); snd('px-glitch2', 0.5, 1.3); glitchK = Math.max(glitchK, 0.3); }
        feed([[killer.name, killer.hex], [' ' + pickOf(VERBS) + ' ', '#8A93C8'], [m.name, m.hex]]);
        if (wasTitan && phase === 'fight') { win(killer); board(); return; }
        const k = mkFor(killer.kills);
        if (k > killer.k) upgrade(killer, k, slay);
        else if (killer.seat) ctx.vibrate(killer.seat, 80);
        if (killer.alive) status(killer);
      } else if (phase !== 'over') feed([[m.name, m.hex], [' ' + (how || 'GLITCHED OUT'), '#FF4A3D']]);
      board();
    }
    function upgrade(m, k, slay) {
      setMk(m, k); if (m.alive) { m.hp = Math.min(m.max, m.hp + 50 + (m.max - MK[Math.max(0, k - 1)].hp)); m.pop = 0.5; }
      for (let i = 0; i < 26; i++) { const a = i / 26 * PI * 2; bit(false, m.x + Math.cos(a) * 0.9, 0.1, m.z + Math.sin(a) * 0.9, 0, 3 + rnd() * 3, 0, 0.12, 0.6, m.col, 0); }
      ripple(m.x, m.z, 0.9); snd(k === 4 ? 'px-titan' : 'px-up', 0.75); if (m.seat) ctx.vibrate(m.seat, 160);
      if (k < 4 || slay) floatText(m, [[slay ? 'TITAN SLAYER! ' : 'UPGRADE ', '#FFD23A'], ['MK ' + ROMAN[k] + ' ' + MK[k].name, '#FFFFFF']]);
      if (k === 4) { shout(`${m.name} IS A TITAN`, 'TAKE THEM DOWN', 2.6, '#FF4AD8'); glitchK = Math.max(glitchK, 0.8); }
      paintTag(m); if (m.alive) status(m);
    }
    // a rocket already in the air can win it for somebody who is blown up: the winner stands in the picture all the same
    function crown(m) { champ = m; if (!m.alive) { m.alive = true; m.drop = 0; m.y = 0; m.vx = m.vz = m.kx = m.kz = 0; collide(m); m.pop = 0.5; } m.inv = 99; m.shield = 0; m.charge = 0; m.hp = m.max; m.root.visible = true; paintTag(m); hud.classList.add('px-champ'); }
    function win(m) {
      phase = 'over'; crown(m); hud.classList.add('px-over'); pt = TEST ? 1.6 : 5.5; shots.length = 0; for (const b of beams) b.life = Math.min(b.life, 0.05); for (const h of hazards) h.t = 99;
      shout(`${m.name} WINS`, 'CHAMPION OF THE MOTHERBOARD', 4.5, m.hex); snd('px-win', 0.9); glitchK = 1; flashK = 0.5;
      if (m.seat) ctx.vibrate(m.seat, 500);
      for (const o of M) if (o.seat) ctx.screen(o.seat, { kind: 'wait', title: o === m ? 'CHAMPION' : 'GAME OVER', body: o === m ? 'Champion of the motherboard.' : `${m.name} won with a TITAN.` });
      chain = M.filter(o => o !== m && o.alive).sort((a, b) => Math.hypot(a.x - m.x, a.z - m.z) - Math.hypot(b.x - m.x, b.z - m.z)); chainT = 0.6;
    }
    let chain = [], chainT = 0, shotD = far; const shot = framer(cam, { pitch: Math.atan2(DIR.y, DIR.z), side: 0.93, top: 0.66, bottom: 0.7 });
    function timeUp() {
      const best = Math.max(...M.map(m => m.kills)), top = M.filter(m => m.kills === best), fewest = Math.min(...top.map(m => m.deaths)), w = top.filter(m => m.deaths === fewest);
      phase = 'over'; if (w.length === 1 && best > 0) crown(w[0]); pt = TEST ? 1.6 : 5; shots.length = 0;
      shout('TIME', champ ? `${champ.name} HAS THE MOST KILLS` : 'NOBODY WINS THE GRID', 4, '#FFD23A'); snd('px-win', 0.7); glitchK = 0.7;
      for (const o of M) if (o.seat) ctx.screen(o.seat, { kind: 'wait', title: 'TIME', body: champ ? (o === champ ? 'Most kills. You win.' : `${champ.name} had the most kills.`) : 'A tie. Nobody wins.' });
      hud.classList.add('px-over');
    }
    function finish() {
      const seats = M.filter(m => m.seat);
      G.results = seats.map(m => ({ id: m.seat.uid, take: Math.min(3, m.deaths), give: m === champ ? 3 : 0, win: m === champ, note: m === champ ? `Champion: ${m.kills} kills, MK ${ROMAN[m.k]}` : `MK ${ROMAN[m.k]} ${MK[m.k].name} · ${m.kills} kill${m.kills === 1 ? '' : 's'} · blown up ${m.deaths}×` }));
      G.headline = champ ? `${champ.name} is the champion of the motherboard` : 'The grid wins this one';
      G.done = true;
    }

    // ----- shooting -----
    function muzzle(m, lx, ly, lz) { const sc = MK[m.k].sc, c = Math.cos(m.aimH), s = Math.sin(m.aimH); return [m.x + (lx * c + lz * s) * sc, (0.95 + ly) * sc, m.z + (-lx * s + lz * c) * sc]; }
    function fire(m, tgt, manual) {
      const S = MK[m.k], boost = (m.over > 0 ? 1.7 : 1) * (finale ? 1.2 : 1);
      if (m.gunT <= 0) {
        m.gunT = 1 / (S.gun.rate * boost); const side = S.gun.n > 1 ? (m.gunSide = 1 - m.gunSide) : 0;
        const [x, y, z] = muzzle(m, side ? -0.6 : 0.6, 0.38, 0.62), h = m.aimH + (rnd() - 0.5) * 0.06;
        shots.push({ k: 'b', x, y, z, vx: Math.sin(h) * 26, vz: Math.cos(h) * 26, h, own: m, dmg: S.gun.dmg, life: 0.75, c: m.col });
        sparks(x, y, z, m.col, 1, 1.5, 0.12, 0); bit(false, x, y, z, Math.sin(h) * 2, 0, Math.cos(h) * 2, 0.32 * MK[m.k].sc, 0.05, WHITE, 0);
        if ((sndShot += 1) < 9) ctx.tone({ type: 'square', f0: 1500 - m.k * 160 + rnd() * 120, f1: 260, dur: 0.06, vol: 0.022 });
      }
      if (S.rocket && m.rocketT <= 0) {
        const t = tgt || nearest(m, 17); if (t) {
          m.rocketT = S.rocket.every / boost;
          for (let i = 0; i < S.rocket.n; i++) { const [x, y, z] = muzzle(m, (i - (S.rocket.n - 1) / 2) * 0.16, 0.12, -0.42), h = m.aimH + (i - (S.rocket.n - 1) / 2) * 0.7 + PI * (0.25 * (i % 2 ? 1 : -1)); shots.push({ k: 'r', x, y: y + 0.3, z, vx: Math.sin(h) * 6, vz: Math.cos(h) * 6, vy: 4, h, own: m, tgt: t, dmg: S.rocket.dmg, life: 2.6, c: m.col, t: 0 }); }
          ctx.tone({ type: 'sawtooth', f0: 220, f1: 640, dur: 0.18, vol: 0.05 });
        }
      }
      if (S.lance && m.lanceT <= 0 && m.charge <= 0 && (manual || (tgt && angDiff(m.aimH, Math.atan2(tgt.x - m.x, tgt.z - m.z)) < 0.12))) { m.charge = 0.42; ctx.tone({ type: 'sine', f0: 300, f1: 1300, dur: 0.4, vol: 0.05 }); }
      if (S.orb && m.orbT <= 0) {
        m.orbT = S.orb.every / boost; const [x, y, z] = muzzle(m, -0.4, 1.04, 0.4), h = m.aimH;
        shots.push({ k: 'o', x, y, z, vx: Math.sin(h) * 13, vz: Math.cos(h) * 13, h, own: m, dmg: S.orb.dmg, r: S.orb.r, life: 1.5, c: new THREE.Color(0xff4ad8) });
        ctx.tone({ type: 'triangle', f0: 160, f1: 70, dur: 0.25, vol: 0.09 });
      }
    }
    function lance(m) {
      const S = MK[m.k].lance || MK[3].lance; m.lanceT = S.every; const [x, y, z] = muzzle(m, 0.36, 0.98, 1.0), dx = Math.sin(m.aimH), dz = Math.cos(m.aimH);
      let len = S.len; for (let d = 0; d < S.len; d += 0.25) { const px = x + dx * d, pz = z + dz * d; if (Math.abs(px) > AX + 0.5 || Math.abs(pz) > AZ + 0.5) { len = d; break; } const b = cellAt(px, pz); if (b && b.hard) { len = d; break; } if (b && b.up > 0.5) hitBlock(b, 60, px, pz); }
      for (const o of M) { if (o === m || !o.alive || o.drop > 0) continue; const ox = o.x - x, oz = o.z - z, along = ox * dx + oz * dz; if (along < 0 || along > len) continue; if (Math.abs(ox * dz - oz * dx) < o.r + 0.25) hurt(o, S.dmg, m, o.x, o.z); }
      beams.push({ k: 'lance', x, y, z, h: m.aimH, len, life: 0.22, max: 0.22, c: m.col.clone().lerp(new THREE.Color(0xffffff), 0.45) });
      sparks(x + dx * len, y, z + dz * len, m.col, 10, 5, 0.12); shake = Math.max(shake, 0.15); ctx.tone({ type: 'sawtooth', f0: 1800, f1: 90, dur: 0.3, vol: 0.08 }); ripple(x + dx * len, z + dz * len, 0.5);
    }
    function hitBlock(b, dmg, x, z) {
      if (b.hard || b.up < 0.5) return; b.hp -= dmg; sparks(x, 0.7, z, 0x9aa4ba, 2, 3, 0.09);
      if (b.hp <= 0) { b.up = 0; b.down = TEST ? 4 : 13 + rnd() * 5; for (let i = 0; i < 10; i++) bit(true, b.x + (rnd() - 0.5) * 0.8, 0.2 + rnd() * 0.9, b.z + (rnd() - 0.5) * 0.8, (rnd() - 0.5) * 5, 2 + rnd() * 4, (rnd() - 0.5) * 5, 0.16 + rnd() * 0.12, 1 + rnd(), rnd() < 0.5 ? 0x232a44 : 0x2bf5ff, 18); snd('px-hit', 0.35, 0.7); ripple(b.x, b.z, 0.4); }
      paintBlock(b);
    }
    function splash(x, z, r, dmg, by, blocksToo = true) {
      for (const o of M) { if (o === by || !o.alive) continue; const d = Math.hypot(o.x - x, o.z - z); if (d < r + o.r) { hurt(o, dmg * (1 - 0.5 * Math.min(1, d / r)), by, o.x, o.z); if (d > 0.01) { o.kx += (o.x - x) / d * 5; o.kz += (o.z - z) / d * 5; } } }
      if (blocksToo) for (let cx = Math.floor(x - r); cx <= Math.ceil(x + r); cx++) for (let cz = Math.floor(z - r); cz <= Math.ceil(z + r); cz++) { const b = cellAt(cx, cz); if (b && Math.hypot(cx - x, cz - z) < r) hitBlock(b, 35, cx, cz); }
    }
    function stepShots(dt) {
      for (let i = shots.length - 1; i >= 0; i--) {
        const s = shots[i]; if (!s) continue; s.life -= dt; let dead = s.life <= 0, boomAt = dead && s.k !== 'b';
        if (s.k === 'r') { // rockets climb, then turn on their target
          s.t += dt; const t = s.tgt && s.tgt.alive ? s.tgt : (s.tgt = nearest(s.own, 30)); const sp = Math.min(15, 6 + s.t * 18);
          if (t) { const want = Math.atan2(t.x - s.x, t.z - s.z); s.h = turnTo(s.h, want, dt * (s.t < 0.25 ? 1 : 4.2)); }
          s.vx = Math.sin(s.h) * sp; s.vz = Math.cos(s.h) * sp; s.vy = (s.vy || 0) - dt * 9; s.y = Math.max(0.7, s.y + s.vy * dt);
          if (rnd() < 0.7) bit(false, s.x, s.y, s.z, 0, 0.4, 0, 0.16, 0.35, 0x6a5a88, -0.5);
        }
        const steps = Math.max(1, Math.ceil(Math.hypot(s.vx, s.vz) * dt / 0.3));
        for (let k = 0; k < steps && !dead; k++) {
          s.x += s.vx * dt / steps; s.z += s.vz * dt / steps;
          if (Math.abs(s.x) > AX + 0.6 || Math.abs(s.z) > AZ + 0.6) { dead = true; boomAt = s.k !== 'b'; sparks(s.x, s.y, s.z, s.c, 3, 3, 0.1); break; }
          const b = cellAt(s.x, s.z); if (b && (b.hard || b.up > 0.5) && s.y < (b.hard ? 2.6 : 1.1 * b.up)) { dead = true; if (s.k === 'b') hitBlock(b, s.dmg, s.x, s.z); else boomAt = true; sparks(s.x, s.y, s.z, s.c, 3, 3, 0.1); break; }
          for (const o of M) { if (o === s.own || !o.alive || o.drop > 0) continue; if (Math.hypot(o.x - s.x, o.z - s.z) < o.r + (s.k === 'o' ? 0.35 : 0.1)) { dead = true; if (s.k === 'b') { hurt(o, s.dmg, s.own, s.x, s.z); o.kx += s.vx * 0.04; o.kz += s.vz * 0.04; } else boomAt = true; break; } }
        }
        if (boomAt) { const r = s.k === 'o' ? s.r : 1.6; splash(s.x, s.z, r, s.dmg, s.own); boom(s.x, s.z, r, s.c, s.k === 'o'); snd(s.k === 'o' ? 'px-big' : 'px-boom2', s.k === 'o' ? 0.6 : 0.35, 1.1 + rnd() * 0.3); }
        if (dead && shots[i] === s) shots.splice(i, 1);
      }
    }

    // ----- pickups and glitches -----
    function spawnPick(kind, x, z) {
      if (x == null) { const free = PADS.filter(([px, pz]) => !cellAt(px, pz) && !picks.some(p => p.x === px && p.z === pz)); if (!free.length) return null; [x, z] = pickOf(free, rnd); }
      const p = { kind: kind || pickOf(['fix', 'fix', 'shield', 'over'], rnd), x, z, t: 0 }; picks.push(p); sparks(x, 0.6, z, PICKS[p.kind].c, 10, 3, 0.1); return p;
    }
    function takePick(m, p) {
      picks.splice(picks.indexOf(p), 1); const P0 = PICKS[p.kind]; snd(p.kind === 'shield' ? 'px-shield' : 'px-pick', 0.6); sparks(p.x, 0.8, p.z, P0.c, 16, 4, 0.12);
      if (p.kind === 'fix') m.hp = Math.min(m.max, m.hp + 60); else if (p.kind === 'shield') { m.shield = 70; m.shieldT = 10; } else m.over = 7;
      floatText(m, [[P0.word, hexOf(P0.c)]], 1.2); if (m.seat) ctx.vibrate(m.seat, 60);
    }
    function glitchZone() {
      const live = M.filter(m => m.alive); const near = live.length && rnd() < 0.7 ? pickOf(live, rnd) : null;
      const cx = Math.max(-AX + 1, Math.min(AX - 1, Math.round(near ? near.x + (rnd() - 0.5) * 3 : (rnd() - 0.5) * 2 * (AX - 2)))), cz = Math.max(-AZ + 1, Math.min(AZ - 1, Math.round(near ? near.z + (rnd() - 0.5) * 3 : (rnd() - 0.5) * 2 * (AZ - 2))));
      const big = finale && rnd() < 0.5 ? 2 : 1; hazards.push({ x: cx, z: cz, r: big, t: TEST ? 0.8 : 1.7, max: TEST ? 0.8 : 1.7 }); snd('px-glitch2', 0.3, 0.8);
    }
    function zap(h) {
      for (const m of M) if (m.alive && m.drop <= 0 && Math.abs(m.x - h.x) < h.r + 0.5 + m.r * 0.5 && Math.abs(m.z - h.z) < h.r + 0.5 + m.r * 0.5) {
        const by = m.lastBy && T - m.lastT < 4 ? m.lastBy : null; // whoever softened them up gets the kill
        hurt(m, 45, by, m.x, m.z);
      }
      for (let x = h.x - h.r; x <= h.x + h.r; x++) for (let z = h.z - h.r; z <= h.z + h.r; z++) { const b = cellAt(x, z); if (b) hitBlock(b, 99, x, z); beams.push({ k: 'zap', x, z, y: 0, life: 0.35, max: 0.35 }); }
      ripple(h.x, h.z, 1.2); shake = Math.max(shake, 0.25); glitchK = Math.max(glitchK, 0.45); snd('px-glitch', 0.6); sparks(h.x, 0.5, h.z, 0xff3a3a, 18, 6, 0.14);
    }

    // ----- bots: keep a fighting distance, circle, grab cubes when hurt, step out of red squares -----
    function bot(m, dt) {
      const t = nearest(m, 40); let mx = 0, mz = 0;
      const want = picks.length && (m.hp < m.max * 0.55 || m.k < 2) ? picks.reduce((a, p) => Math.hypot(p.x - m.x, p.z - m.z) < Math.hypot(a.x - m.x, a.z - m.z) ? p : a) : null;
      if (want && Math.hypot(want.x - m.x, want.z - m.z) < 9) { mx = want.x - m.x; mz = want.z - m.z; }
      else if (t) { const dx = t.x - m.x, dz = t.z - m.z, d = Math.hypot(dx, dz) || 1, keepD = 5.5 + (m.k === 4 ? 1.5 : 0) + Math.sin(m.botA + T * 0.3) * 1.5, f = Math.max(-1, Math.min(1, (d - keepD) / 2.5)), s = Math.sin(T * 0.7 + m.botA) > 0 ? 1 : -1; mx = dx / d * f - dz / d * s * 0.8; mz = dz / d * f + dx / d * s * 0.8; }
      for (const h of hazards) { const dx = m.x - h.x, dz = m.z - h.z, d = Math.hypot(dx, dz); if (d < h.r + 1.8) { mx += dx / (d || 1) * 3; mz += dz / (d || 1) * 3; } }
      if (Math.abs(m.x) > AX - 1.5) mx -= Math.sign(m.x) * 0.8; if (Math.abs(m.z) > AZ - 1.5) mz -= Math.sign(m.z) * 0.8;
      m.botT -= dt; if (m.botT <= 0) { m.botT = 0.8; const moved = Math.hypot(m.x - m.lx, m.z - m.lz); m.stuck = moved < 0.6 && Math.hypot(mx, mz) > 0.2 ? 0.7 : 0; m.lx = m.x; m.lz = m.z; m.stuckA = rnd() * PI * 2; }
      if (m.stuck > 0) { m.stuck -= dt; mx = Math.cos(m.stuckA); mz = Math.sin(m.stuckA); }
      const q = Math.hypot(mx, mz); return q > 0.01 ? { x: mx / Math.max(1, q), y: -mz / Math.max(1, q) } : { x: 0, y: 0 };
    }
    function collide(m) {
      for (let cx = Math.round(m.x) - 1; cx <= Math.round(m.x) + 1; cx++) for (let cz = Math.round(m.z) - 1; cz <= Math.round(m.z) + 1; cz++) {
        const b = cellAt(cx, cz); if (!b || (!b.hard && b.up < 0.5)) continue;
        const nx = Math.max(cx - 0.5, Math.min(cx + 0.5, m.x)), nz = Math.max(cz - 0.5, Math.min(cz + 0.5, m.z)), dx = m.x - nx, dz = m.z - nz, d = Math.hypot(dx, dz);
        if (d < m.r) { if (d > 1e-4) { m.x = nx + dx / d * m.r; m.z = nz + dz / d * m.r; } else if (Math.abs(m.x - cx) > Math.abs(m.z - cz)) m.x = cx + (m.x < cx ? -1 : 1) * (0.5 + m.r); else m.z = cz + (m.z < cz ? -1 : 1) * (0.5 + m.r); } // (right inside one: out by the nearest side)
      }
      m.x = Math.max(-AX - 0.5 + m.r, Math.min(AX + 0.5 - m.r, m.x)); m.z = Math.max(-AZ - 0.5 + m.r, Math.min(AZ + 0.5 - m.r, m.z));
    }

    function stepMech(m, dt) {
      const S = MK[m.k];
      if (!m.alive) { if (phase === 'fight' && (m.resp -= dt) <= 0) spawn(m); return; }
      if (m.drop > 0) { m.drop -= dt; const k = Math.max(0, m.drop / (TEST ? 0.2 : 0.6)); m.y = 14 * k * k; if (m.drop <= 0) land(m); return; }
      m.inv = Math.max(0, m.inv - dt); m.over = Math.max(0, m.over - dt); m.flash = Math.max(0, m.flash - dt); m.pop = Math.max(0, m.pop - dt);
      if (m.shield > 0 && (m.shieldT -= dt) <= 0) m.shield = 0;
      m.gunT -= dt; m.rocketT -= dt; m.lanceT -= dt; m.orbT -= dt;
      const live = phase === 'fight', c = m.seat ? ctx.ctl(m.seat) : null; if (c && Math.hypot(c.x, c.y) + Math.hypot(c.ax || 0, c.ay || 0) > 0.1) m.idle = 0; else m.idle += dt;
      const b = live && (!m.seat || m.seat.bot) ? bot(m, dt) : null;
      const sx = live ? (b ? b.x : c.x) : 0, sy = live ? (b ? b.y : c.y) : 0, sp = S.sp * (m.over > 0 ? 1.2 : 1) * (finale ? 1.1 : 1) * (m.charge > 0 ? 0.45 : 1);
      m.vx += (sx * sp - m.vx) * Math.min(1, dt * 16); m.vz += (-sy * sp - m.vz) * Math.min(1, dt * 16);
      m.x += (m.vx + m.kx) * dt; m.z += (m.vz + m.kz) * dt; const kd = Math.max(0, 1 - dt * 7); m.kx *= kd; m.kz *= kd;
      collide(m);
      const v = Math.hypot(m.vx, m.vz); if (v > 0.6) m.legH = turnTo(m.legH, Math.atan2(m.vx, m.vz), dt * 12);
      // (a phone nobody has touched for ten seconds holds its fire, or it could win asleep)
      // aim: the right stick, a little help toward a mech near the line; let go and it aims at the closest one
      if (live) {
        const ax = c ? c.ax || 0 : 0, ay = c ? c.ay || 0 : 0, manual = !b && Math.hypot(ax, ay) > 0.35;
        let want = m.aimH, tgt = null, fireNow = false;
        if (manual) { want = Math.atan2(ax, -ay); tgt = nearest(m, 17, 0.22, want); if (tgt) want = turnTo(want, leadTo(m, tgt, 1), 0.16); fireNow = true; }
        else { tgt = nearest(m, b ? 15 : 14); if (tgt) { want = leadTo(m, tgt, 0.4) + (b ? Math.sin(T * 2.3 + m.botA) * 0.07 : 0); fireNow = angDiff(m.aimH, want) < 0.35 && (b || m.idle < 10) && between(m.x, m.z, tgt.x, tgt.z) < 2; } else if (v > 0.6) want = m.legH; }
        m.aimH = turnTo(m.aimH, want, dt * (m.charge > 0 ? 2.2 : manual ? 15 : 11)); m.tgt = tgt;
        if (fireNow) fire(m, tgt, manual);
        if (m.charge > 0) { m.charge -= dt; if (m.charge <= 0) lance(m); }
        for (const p of [...picks]) if (Math.hypot(p.x - m.x, p.z - m.z) < m.r + 0.45) takePick(m, p);
      }
      if (m.hp < m.max * 0.3 && rnd() < dt * 14) { bit(false, m.x + (rnd() - 0.5) * 0.4, 1.4 * S.sc, m.z + (rnd() - 0.5) * 0.4, (rnd() - 0.5), 1.5 + rnd(), (rnd() - 0.5), 0.22 + rnd() * 0.15, 0.7, 0x2a2238, -1.2); if (rnd() < 0.3) sparks(m.x, 1.3 * S.sc, m.z, 0xffb020, 2, 3, 0.08); }
      // walk cycle: stride with speed, a stomp at each footfall (a TITAN shakes the screen)
      const was = Math.sin(m.stride); m.stride += v * dt * 2.6 / S.sc; const now = Math.sin(m.stride);
      if (v > 0.8 && Math.sign(was) !== Math.sign(now)) { bit(false, m.x, 0.08, m.z, 0, 0.5, 0, 0.12 * S.sc, 0.3, 0x4a4a7a, 0); if (m.k >= 3) { shake = Math.max(shake, 0.05 * (m.k - 2)); ripple(m.x, m.z, 0.25); } }
    }
    function drawMech(m) {
      if (!m.alive) return; const S = MK[m.k], v = Math.hypot(m.vx, m.vz), sw = Math.min(1, v / 3) * 0.55, s = Math.sin(m.stride);
      m.root.position.set(m.x, m.y + Math.abs(Math.cos(m.stride)) * 0.06 * Math.min(1, v / 3), m.z);
      m.legs.rotation.y = m.legH; m.legL.rotation.x = s * sw; m.legR.rotation.x = -s * sw;
      m.upper.rotation.y = m.aimH; m.upper.rotation.x = m.charge > 0 ? -0.08 : 0; m.upper.position.y = 0.95 - Math.abs(s) * 0.03;
      const pop = m.pop > 0 ? 1 + Math.sin(m.pop / 0.5 * PI) * 0.18 : 1; m.root.scale.setScalar(S.sc * pop);
      m.root.visible = !(m.inv > 0 && m.inv < 50 && m.drop <= 0 && Math.floor(T * 16) % 3 === 0); // just spawned: flickers like a hologram
      if (m.flash > 0) m.mat.emissive.copy(m.col).lerp(WHITE, 0.4).multiplyScalar(0.2); else if (m.over > 0) m.mat.emissive.copy(m.col).multiplyScalar(0.25 + Math.sin(T * 20) * 0.15); else m.mat.emissive.copy(m.col).multiplyScalar(0.07);
    }

    function startFight() { phase = 'fight'; shout('FIGHT', 'EVERY KILL IS AN UPGRADE', 1.3, '#FFD23A', true); snd('px-glitch', 0.5); glitchK = 0.6; for (const m of M) status(m); }
    // ----- the frame -----
    const tmpV = new THREE.Vector3(), tmpB = new THREE.Vector2(), tags = [];
    G.update = dt0 => {
      const dt = stopT > 0 ? dt0 * 0.12 : dt0; stopT -= dt0; // a kill freezes the world for a blink (hit stop)
      T += dt; pt -= dt; sndShot = Math.max(0, sndShot - dt * 30);
      floorM.uniforms.time.value = T; post.uniforms.time.value = T;
      for (const r of rip) if (r.w > 0) { r.z += dt; if (r.z > 1.1) r.w = 0; }
      if (phase === 'intro') {
        const every = TEST ? 0.05 : 0.32, n = Math.min(M.length, Math.floor(Math.max(0, (TEST ? 1 : 3.4) - pt) / every) + 1);
        while (introStep < n) { const m = M[introStep++]; spawn(m, SPAWNS[(introStep - 1) % SPAWNS.length]); m.inv = 0.8; }
        if (pt <= 0) startFight();
      } else if (phase === 'fight') {
        left -= dt; clock(left);
        if (!finale && left <= 45) { finale = true; shout('OVERCLOCK', 'FINAL 45 SECONDS · EVERYTHING IS FASTER', 2.2, '#FF4A3D'); glitchK = 0.7; snd('px-glitch', 0.6); hud.classList.add('px-hot'); }
        if ((hazT -= dt) <= 0) { hazT = (finale ? 2.4 : 5.5) + rnd() * 3; glitchZone(); if (finale && rnd() < 0.5) glitchZone(); }
        if ((pickT -= dt) <= 0) { pickT = 7 + rnd() * 5; if (picks.length < 3) spawnPick(); }
        if (left <= 0) timeUp();
      } else if (phase === 'over') {
        if (chain.length && (chainT -= dt) <= 0) { const o = chain.shift(); if (o.alive) { o.deaths--; die(o, null, 'GOT OUTCLASSED'); } chainT = 0.35; } // the champion's glory: everyone else pops, no drinks for it
        if (champ) { camAt.lerp(tmpV.set(champ.x * 0.9, 6, champ.z + 10.5), Math.min(1, dt * 1.6)); lookAt.lerp(tmpV.set(champ.x, 3, champ.z), Math.min(1, dt * 2)); champ.aimH = turnTo(champ.aimH, Math.sin(T * 1.6) * 0.5, dt * 5); champ.legH = turnTo(champ.legH, 0, dt * 5); light(champ.x, champ.z, 3 + Math.sin(T * 5) * 0.8, champ.col, 0.8); if (rnd() < dt * 40) { const a = rnd() * PI * 2; bit(false, champ.x + Math.cos(a) * 2, 0.1, champ.z + Math.sin(a) * 2, 0, 3 + rnd() * 3, 0, 0.14, 0.9, rnd() < 0.5 ? champ.col : WHITE, 0); } } // it turns to the picture and the grid lights up round it
        if (pt <= 0) { finish(); return; }
      }
      for (const m of M) stepMech(m, dt);
      // mechs push each other apart
      for (let i = 0; i < M.length; i++) for (let j = i + 1; j < M.length; j++) { const a = M[i], b = M[j]; if (!a.alive || !b.alive || a.drop > 0 || b.drop > 0) continue; const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), r = a.r + b.r; if (d < r && d > 1e-4) { const p = (r - d) / 2; a.x -= dx / d * p; a.z -= dz / d * p; b.x += dx / d * p; b.z += dz / d * p; } }
      stepShots(dt);
      for (let i = hazards.length - 1; i >= 0; i--) { const h = hazards[i]; if ((h.t -= dt) <= 0) { if (phase === 'fight') zap(h); hazards.splice(i, 1); } }
      for (const b of blocks) if (b.up < 1) { if (b.up <= 0) { const was = b.down; b.down -= dt; if (was > 1.5 && b.down <= 1.5) paintBlock(b); if (b.down <= 0 && !M.some(m => m.alive && Math.abs(m.x - b.x) < 0.5 + m.r && Math.abs(m.z - b.z) < 0.5 + m.r)) { b.hp = 50; b.up = 0.02; sparks(b.x, 0.3, b.z, 0x2bf5ff, 8, 2, 0.08); } } else { b.up = Math.min(1, b.up + dt * 1.6); if (b.up < 0.6 && M.some(m => m.alive && m.drop <= 0 && Math.abs(m.x - b.x) < 0.5 + m.r * 0.7 && Math.abs(m.z - b.z) < 0.5 + m.r * 0.7)) { b.up = 0; b.down = 1; } paintBlock(b, 1 - b.up); } } // (somebody walked onto it: it waits)
      for (const p of picks) p.t += dt;
      fadeLit(dt); for (const m of M) if (m.alive && m.drop <= 0) light(m.x, m.z, m.r + 0.15, m.col, m.k === 4 ? 0.55 + Math.sin(T * 8) * 0.2 : 0.34);
      // ----- draw: mechs, tags, bits -----
      for (const m of M) drawMech(m);
      let n = 0; for (const s of shots) { if (s.k !== 'b') continue; putY(bulletI, n++, s.x, s.y, s.z, 1, 1, 1, s.h, _c.copy(s.c).multiplyScalar(1.15)); if (n >= 320) break; } bulletI.count = n;
      n = 0; for (const s of shots) { if (s.k !== 'r') continue; putY(rocketI, n++, s.x, s.y, s.z, 1.3, 1.3, 1.3, s.h, _c.copy(s.c).lerp(WHITE, 0.45).multiplyScalar(1.5)); if (n >= 60) break; } rocketI.count = n;
      n = 0; for (const s of shots) { if (s.k !== 'o') continue; const k = 1 + Math.sin(T * 30) * 0.15; putY(orbI, n++, s.x, s.y, s.z, k, k, k, T * 6, _c.setRGB(2.4, 0.6, 2.2)); if (n >= 24) break; } orbI.count = n;
      n = 0; for (const m of M) { if (!m.alive) continue; const k = MK[m.k].sc * (m.drop > 0 ? Math.max(0.3, 1 - m.y / 14) : 1); putY(ringI, n, m.x, 0.03, m.z, k, 1, k, PI / 8, _c.copy(m.col).multiplyScalar(m.k === 4 ? 1.2 + Math.sin(T * 8) * 0.5 : 0.75)); putY(shadowI, n++, m.x, 0.02, m.z, k, 1, k, 0); } shadowI.count = ringI.count = n;
      n = 0; for (const m of M) { if (!m.alive || m.shield <= 0 || m.drop > 0) continue; const k = MK[m.k].sc * 1.05 + Math.sin(T * 8) * 0.03; putY(shieldI, n++, m.x, 0.95 * MK[m.k].sc, m.z, k, k * 1.05, k, T, _c.setRGB(0.2, 0.9, 1.6).multiplyScalar(m.shieldT < 2 && Math.floor(T * 10) % 2 ? 0.3 : 1)); } shieldI.count = n;
      n = 0; for (const p of picks) { const c = _c.set(PICKS[p.kind].c).multiplyScalar(1.6 + Math.sin(T * 6) * 0.4); putY(pickI, n++, p.x, 0.7 + Math.sin(p.t * 3) * 0.12, p.z, Math.min(1, p.t * 4), Math.min(1, p.t * 4), Math.min(1, p.t * 4), p.t * 2.5, c); } pickI.count = n;
      n = 0; for (const h of hazards) { const on = Math.floor(h.t * (h.t < 0.6 ? 16 : 7)) % 2 === 0, k = on ? 1.8 : 0.5; for (let x = h.x - h.r; x <= h.x + h.r; x++) for (let z = h.z - h.r; z <= h.z + h.r; z++) if (n < 64) putY(warnI, n++, x, 0.04, z, 1, 1, 1, 0, _c.setRGB(1.2 * k, 0.08 * k, 0.1 * k)); } warnI.count = n;
      // beams: lance shots, lance aim lines, glitch pillars, flashes
      for (let i = beams.length - 1; i >= 0; i--) if ((beams[i].life -= dt) <= 0) beams.splice(i, 1);
      n = 0;
      for (const m of M) if (m.alive && m.drop > 0 && n < 40) { const k = 1 - m.y / 14; putY(beamI, n++, m.x, 6, m.z, 0.5 + k * 0.6, 12, 0.5 + k * 0.6, PI / 4, _c.copy(m.col).multiplyScalar(0.25 + k * 0.6)); }
      for (const m of M) if (m.alive && m.charge > 0 && n < 40) { const [x, y, z] = muzzle(m, 0.36, 0.98, 1.0), len = MK[3].lance.len, f = Math.floor(T * 30) % 2 ? 1 : 0.4; putY(beamI, n++, x + Math.sin(m.aimH) * len / 2, y, z + Math.cos(m.aimH) * len / 2, 0.05, 0.05, len, m.aimH, _c.copy(m.col).multiplyScalar(f * 1.5)); }
      for (const b of beams) {
        if (n >= 40) break; const k = b.life / b.max;
        if (b.k === 'lance') putY(beamI, n++, b.x + Math.sin(b.h) * b.len / 2, b.y, b.z + Math.cos(b.h) * b.len / 2, 0.45 * k + 0.05, 0.45 * k + 0.05, b.len, b.h, _c.copy(b.c).multiplyScalar(1 + 2 * k));
        else if (b.k === 'zap') putY(beamI, n++, b.x, 2.5, b.z, 0.9 * k, 5, 0.9 * k, 0, _c.setRGB(2.5 * k, 0.4 * k, 0.6 * k));
        else { const q = b.s * (1.5 - k); putY(beamI, n++, b.x, b.y, b.z, q, q * 0.7, q, PI / 4, _c.copy(b.c).multiplyScalar(k * 1.2)); }
      }
      beamI.count = n;
      nGlow = 0; nLit = 0; let ng = 0, nl = 0;
      for (let i = P.length - 1; i >= 0; i--) {
        const p = P[i]; p.life -= dt; if (p.life <= 0) { P[i] = P[P.length - 1]; P.pop(); spare.push(p); continue; }
        p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        if (p.y < p.s * 0.5) { p.y = p.s * 0.5; p.vy *= -0.35; p.vx *= 0.6; p.vz *= 0.6; p.sp *= 0.6; }
        const k = p.s * Math.min(1, p.life / p.max * 2.2);
        if (p.lit) { if (nl >= cap.lit) continue; p.rx += p.sp * dt; _e.set(p.rx, p.ry + p.rx * 0.5, 0); _q.setFromEuler(_e); debI.setMatrixAt(nl, _m.compose(_p.set(p.x, p.y, p.z), _q, _s.set(k, k, k))); debI.setColorAt(nl++, p.c); nLit++; }
        else { if (ng >= cap.glow) continue; putY(glowI, ng++, p.x, p.y, p.z, k, k, k, p.rx, _c.copy(p.c).multiplyScalar(p.g < 0 ? 0.5 : 1.6 * Math.min(1, p.life / p.max * 2))); nGlow++; }
      }
      glowI.count = ng; debI.count = nl;
      for (const mesh of [bulletI, rocketI, orbI, glowI, debI, beamI, shieldI, pickI, shadowI, ringI, warnI]) { // only the ones in use go to the graphics card
        if (!mesh.count) continue; const a = mesh.instanceMatrix, c = mesh.instanceColor; a.clearUpdateRanges(); a.addUpdateRange(0, mesh.count * 16); a.needsUpdate = true; c.clearUpdateRanges(); c.addUpdateRange(0, mesh.count * 3); c.needsUpdate = true;
      }
      // camera, shake and the post effects
      shake = Math.max(0, shake - dt * 1.6); glitchK = Math.max(0, glitchK - dt * 1.8); flashK = Math.max(0, flashK - dt * 2.5);
      if (phase !== 'over') { // as close as it can stand with every mech in the picture: two players fill the screen, seven see the whole grid
        shot.clear(); for (const m of M) { const y = 2.7 * MK[m.k].sc; if (m.alive) { shot.add(m.x - 1, 0, m.z + 0.8); shot.add(m.x + 1, 0, m.z + 0.8); shot.add(m.x - 1, y, m.z); shot.add(m.x + 1, y, m.z); } else { shot.add(m.x, 0, m.z); } }
        let x0 = 99, x1 = -99, z0 = 99, z1 = -99; for (const m of M) { x0 = Math.min(x0, m.x); x1 = Math.max(x1, m.x); z0 = Math.min(z0, m.z); z1 = Math.max(z1, m.z); }
        let cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, d = Math.min(far, Math.max(far * 0.62, shot.away(cx, cz) + 1.5)); const k = Math.min(1, (1 - d / far) / 0.2); if (phase === 'intro') d = far; // far out it looks at the middle of the grid again
        cx *= phase === 'intro' ? 0 : k; cz = LOOK.z + (phase === 'intro' ? 0 : (cz - LOOK.z) * k);
        const go = Math.min(1, dt * (d > shotD ? 3.5 : 0.8)), pan = Math.min(1, dt * 1.6); shotD += (d - shotD) * go; lookAt.x += (cx - lookAt.x) * pan; lookAt.z += (cz - lookAt.z) * pan; lookAt.y += -lookAt.y * pan; camAt.copy(lookAt).addScaledVector(DIR, shotD);
      }
      const sh = shake * shake * 1.4; cam.position.set(camAt.x + (rnd() - 0.5) * sh, camAt.y + (rnd() - 0.5) * sh, camAt.z + (rnd() - 0.5) * sh); cam.lookAt(lookAt); cam.updateMatrixWorld();
      floorM.uniforms.hot.value = finale && phase === 'fight' ? 0.25 + Math.sin(T * 4) * 0.15 : 0;
      post.uniforms.glitch.value = glitchK; post.uniforms.flash.value = flashK * 0.5; post.uniforms.red.value = finale && phase === 'fight' ? 0.12 + Math.sin(T * 4) * 0.08 : 0;
      // the HUD: tags follow their mechs
      renderer.getDrawingBufferSize(tmpB); if (tmpB.x !== buf.x || tmpB.y !== buf.y) fit(W, H); // (the picture's quality changed)
      const hw = W, hh = H, tagH = hudPx * 14; tags.length = 0;
      for (const m of M) {
        const on = m.alive && m.y < 2 && !(phase === 'over' && m === champ); if (on !== m.tagOn) { m.tagOn = on; m.tag.style.opacity = on ? 1 : 0; } if (!on) { m.tagUp = 0; continue; }
        paintTag(m); tmpV.set(m.x, m.y + 2.25 * MK[m.k].sc, m.z).project(cam); m.tagX = (tmpV.x + 1) / 2 * hw; m.tagY = (1 - tmpV.y) / 2 * hh; m.tagW = (m.name.length + 1 + ROMAN[m.k].length) * 6 * hudPx; tags.push(m);
      }
      tags.sort((a, b) => b.tagY - a.tagY); // from the front row back: a name that would lie on another one moves up over it
      for (let i = 0; i < tags.length; i++) {
        const m = tags[i]; let up = 0; for (let j = 0; j < i; j++) { const o = tags[j]; if (Math.abs(o.tagX - m.tagX) < (o.tagW + m.tagW) / 2 && Math.abs(o.tagAt - (m.tagY - up)) < tagH) up = m.tagY - o.tagAt + tagH; }
        m.tagAt = m.tagY - up; m.tagUp += (up - m.tagUp) * Math.min(1, dt0 * 12);
        const x = Math.max(m.tagW / 2, Math.min(hw - m.tagW / 2, m.tagX)), y = Math.max(tagH, m.tagY - m.tagUp); m.tag.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(-50%, -100%)`;
        const hp = Math.max(0, Math.ceil(m.hp / m.max * 22)), sh = Math.min(22, Math.ceil(m.shield / 70 * 22)); if (hp !== m.hpWas) { m.hpWas = hp; m.tagHp.style.width = hp / 0.22 + '%'; m.tagHp.style.background = hp <= 6 ? '#FF4A3D' : ''; } if (sh !== m.shWas) { m.shWas = sh; m.tagSh.style.width = sh / 0.22 + '%'; }
      }
      for (let i = floaters.length - 1; i >= 0; i--) { const f = floaters[i]; f.t -= dt; if (f.t <= 0) { f.d.remove(); floaters.splice(i, 1); continue; } const m = f.m; tmpV.set(m.x, (m.y || 0) + 2.9 * MK[m.k].sc + (1 - f.t / f.max) * 0.8, m.z).project(cam); f.d.style.opacity = Math.min(1, f.t * 3); const half = f.w * hudPx / 2; f.d.style.transform = `translate(${Math.round(Math.max(half, Math.min(hw - half, (tmpV.x + 1) / 2 * hw)))}px, ${Math.round(Math.max(hudPx * 10, (1 - tmpV.y) / 2 * hh - m.tagUp))}px) translate(-50%, -100%)`; }
      for (let i = feedLines.length - 1; i >= 0; i--) { const f = feedLines[i]; if ((f.t -= dt) <= 0) { f.d.remove(); feedLines.splice(i, 1); } else f.d.style.opacity = Math.min(1, f.t); }
      if (shoutT > 0 && (shoutT -= dt) <= 0) { el.shout.classList.remove('on'); hud.classList.remove('px-loud'); }
      if (Math.floor(T * 4) !== Math.floor((T - dt) * 4)) { board(); rule(); }
    };
    G.resize = (w, h) => fit(w, h);
    G.dispose = () => { for (const m of M) if (m.geo) for (const g of Object.values(m.geo)) g.dispose(); for (const o of own) o.dispose && o.dispose(); scene.onBeforeRender = () => { }; world.traverse(o => { if (o.isInstancedMesh) o.dispose(); }); world.clear(); };
    // test hooks
    G.place = (i, x, z) => { const m = M[i]; m.x = x; m.z = z; m.vx = m.vz = m.kx = m.kz = 0; m.drop = 0; m.y = 0; };
    G.hit = (i, j, dmg) => hurt(M[i], dmg, j == null ? null : M[j], M[i].x, M[i].z);
    G.setKills = (i, k) => { const m = M[i]; m.kills = k; setMk(m, mkFor(k)); m.hp = m.max; m.tagK = -1; board(); status(m); };
    G.spawnPick = (kind, x, z) => spawnPick(kind, x, z);
    G.glitch = (x, z) => { const h = { x, z, r: 1, t: 0.01, max: 0.01 }; hazards.push(h); return h; };
    G.breakBlock = i => { const b = blocks[i]; if (b) hitBlock(b, 999, b.x, b.z); return b; };

    fit(W, H); shotD = far; camAt.copy(CAM); clock(left); board(); rule(); ctx.warmView(world, cam, rt);
    shout('PIXEL', 'BOOTING MECHS...', TEST ? 1 : 3, '#2BF5FF', true);
    for (const m of M) if (m.seat) { screenTwo(m); ctx.status(m.seat, { msg: 'MK I SPARK' }); }
    return G;
  },
};
