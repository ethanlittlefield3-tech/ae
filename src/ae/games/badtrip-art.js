// ---------- BAD TRIP: how the hallway looks, tripping and sober ----------
// Everything the views draw is made here: the six universes (and the real hallway, which is a dull one), their wallpaper,
// carpets and doors, the shaders that make it all breathe, and the friends, who are lizards until somebody is sober.
//
// The trip is in the walls and never in the camera: a camera that rolls, sways or shakes makes people on a couch sick.
// One soft field moves every point of the hallway by where it stands (`uAmp`, 0 when sober), so walls, floor, doors and
// friends move together and no crack ever opens between two pieces. Patterns, lamps and the numbers on the floor go by the
// place in the world too, so nothing shows where one tile ends and the next begins.
//
// A door wall closes the hallway from side to side and an open door is a lit picture, so nobody ever sees past the room
// they are in: each room is its own set of pieces, and a view draws only the room (two, in a doorway) its camera stands in,
// and only the friends in there. There are no lights: the lamps and the shade of each side are sums in the shader.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { COLS, NZ, START, ROOM, ROOMS, squareName } from './badtrip-logic.js';

const PI = Math.PI;
export const S = 2, CEIL = 3.4, DEEP = 1.3; // a square is 2 wide, the ceiling is at 3.4, the floor is 1.3 thick (seen at a hole's edge)

export const WORLDS = [
  { name: 'THE BREATHING MOTEL', pat: 'motel', wall: '#7d3f7a', wall2: '#a85a94', low: '#3d1e33', trim: '#d9a441', floorA: 0x9a3355, floorB: 0x6a2348, ceil: 0x5a3450, fog: 0x2a1030, pit: 0x1c0414, glow: 0xffd27a, dots: 0xff9adf, amp: 0.13, rug: 'swirl' },
  { name: 'CANDY LAND', pat: 'candy', wall: '#ff9fd2', wall2: '#ffffff', low: '#ff4f8f', trim: '#fff4d8', floorA: 0x8ff0cc, floorB: 0xfff0a0, ceil: 0xffc4e4, fog: 0xd873ac, pit: 0x7a1450, glow: 0x7affea, dots: 0xffffff, amp: 0.1, rug: 'tile' },
  { name: 'THE DEEP END', pat: 'deep', wall: '#1f7fae', wall2: '#59c7dd', low: '#12506e', trim: '#8fe6d0', floorA: 0x2f8fa8, floorB: 0x1f6684, ceil: 0x1b5a7c, fog: 0x0a3a58, pit: 0x020c18, glow: 0x8affff, dots: 0xbfefff, amp: 0.12, rug: 'water' },
  { name: "HELL'S KITCHEN", pat: 'hell', wall: '#b8371c', wall2: '#ffb04a', low: '#efe6d6', trim: '#2a1a16', floorA: 0xf2e9da, floorB: 0x3a3230, ceil: 0x5a1c10, fog: 0x4a0e04, pit: 0x9a2404, glow: 0xffb04a, dots: 0xffb04a, amp: 0.08, rug: 'tile' },
  { name: 'LOST IN SPACE', pat: 'space', wall: '#565a86', wall2: '#a9b0e8', low: '#343756', trim: '#b09aff', floorA: 0x7e82a8, floorB: 0x5c6088, ceil: 0x343858, fog: 0x0c0a26, pit: 0x04020e, glow: 0xb09aff, dots: 0xffffff, amp: 0.07, rug: 'plate' },
  { name: "GRANDMA'S HOUSE", pat: 'grandma', wall: '#d8c79c', wall2: '#c65f6d', low: '#7a4a2a', trim: '#f4ead0', floorA: 0x7c9a4c, floorB: 0x5f7e3c, ceil: 0xe8dcc0, fog: 0x7a6844, pit: 0x20140a, glow: 0xfff0b0, dots: 0xffe0f0, amp: 0.12, rug: 'swirl' },
];
// the hallway as it is: somebody's flat, under office lamps
export const SOBER = { name: 'REAL', pat: 'real', wall: '#c8c0ac', wall2: '#bdb49e', low: '#a39a86', trim: '#efeadd', floorA: 0x9a8f80, floorB: 0x887d70, ceil: 0xd8d6cc, fog: 0x6a6a66, pit: 0x060606, glow: 0xfff6dc, dots: 0xffffff, amp: 0, rug: 'plain' };

const canvas = (w, h) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; return [cv, cv.getContext('2d')]; };
const texOf = (cv, wrap = true) => { const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; };
const mix = (a, b, k) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString();

// a wall from the skirting board to the ceiling, 4 units of it, in its own colours. It meets itself at the sides.
function wallTex(W) {
  const w = 512, h = 448, [cv, g] = canvas(w, h), Y = m => h - m / CEIL * h, box = (y1, y0, c) => { g.fillStyle = c; g.fillRect(0, Y(y1), w, Y(y0) - Y(y1)); };
  const grd = g.createLinearGradient(0, 0, 0, h); grd.addColorStop(0, mix(W.wall, '#000000', 0.3)); grd.addColorStop(0.45, W.wall); grd.addColorStop(1, mix(W.wall, '#000000', 0.2)); g.fillStyle = grd; g.fillRect(0, 0, w, h);
  g.save(); g.beginPath(); g.rect(0, Y(3.2), w, Y(1) - Y(3.2)); g.clip(); // ----- the paper, over the rail
  const P = W.pat, light = W.wall2, dark = mix(W.wall, '#000000', 0.28), top = Y(3.2), ph = Y(1) - top;
  if (P === 'motel') { // stripes with a diamond on every second one
    for (let x = 0; x < w; x += 64) { g.fillStyle = dark; g.fillRect(x, top, 32, ph); g.fillStyle = light; g.fillRect(x + 1, top, 3, ph); g.fillRect(x + 28, top, 3, ph);
      for (let y = 0; y < 4; y++) { const cx = x + 48, cy = top + (y + 0.5) * ph / 4; g.beginPath(); g.moveTo(cx, cy - 26); g.quadraticCurveTo(cx + 4, cy - 5, cx + 15, cy); g.quadraticCurveTo(cx + 4, cy + 5, cx, cy + 26); g.quadraticCurveTo(cx - 4, cy + 5, cx - 15, cy); g.quadraticCurveTo(cx - 4, cy - 5, cx, cy - 26); g.fill(); } }
  } else if (P === 'candy') { const cs = ['#ffffff', '#7affea', '#fff27a', '#ff5fa2', '#b98aff'];
    for (let y = 0; y < 5; y++) for (let x = 0; x < 8; x++) { const cx = x * 64 + (y % 2) * 32 + 16, cy = top + (y + 0.5) * ph / 5; g.fillStyle = cs[(x * 2 + y * 3) % 5]; g.beginPath(); g.arc(cx, cy, 15, 0, PI * 2); g.fill(); g.fillStyle = '#ffffffb0'; g.beginPath(); g.arc(cx - 5, cy - 5, 4, 0, PI * 2); g.fill(); }
  } else if (P === 'deep') { g.lineWidth = 7;
    for (let y = 0; y < 7; y++) { g.strokeStyle = y % 2 ? light : dark; g.globalAlpha = y % 2 ? 0.55 : 0.8; g.beginPath(); for (let x = -8; x <= w + 8; x += 8) g.lineTo(x, top + (y + 0.6) * ph / 7 + Math.sin(x / w * PI * 6 + y) * 9); g.stroke(); } g.globalAlpha = 1;
    [[90, 0.3, 1], [330, 0.62, -1], [450, 0.2, 1]].forEach(([x, y, d]) => { const cy = top + y * ph; g.fillStyle = W.trim; g.beginPath(); g.ellipse(x, cy, 27, 14, 0, 0, PI * 2); g.fill(); g.beginPath(); g.moveTo(x - d * 20, cy); g.lineTo(x - d * 44, cy - 15); g.lineTo(x - d * 44, cy + 15); g.fill(); g.fillStyle = '#0a2a3a'; g.beginPath(); g.arc(x + d * 14, cy - 3, 4, 0, PI * 2); g.fill(); });
  } else if (P === 'hell') { // flames that lick up from the tiles
    for (let k = 0; k < 3; k++) { g.fillStyle = ['#7a1a0c', '#ff6a1e', '#ffd23a'][k]; const n = 8, fw = w / n, fh = ph * [0.95, 0.62, 0.32][k];
      for (let i = -1; i <= n; i++) { const x = i * fw + (k % 2) * fw / 2, hh = fh * (0.72 + 0.28 * Math.sin((i + n) % n * 2.4 + k)), y = Y(1); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + fw * 0.05, y - hh * 0.55, x + fw * 0.62, y - hh); g.quadraticCurveTo(x + fw * 0.6, y - hh * 0.5, x + fw * 1.02, y); g.fill(); } }
  } else if (P === 'space') { g.lineWidth = 5; g.strokeStyle = dark; for (let x = 0; x <= w; x += 128) { g.beginPath(); g.moveTo(x, top); g.lineTo(x, Y(1)); g.stroke(); }
    for (let i = 0; i < 4; i++) { const cx = i * 128 + 64, cy = top + ph * 0.45; g.fillStyle = light; g.beginPath(); g.arc(cx, cy, 47, 0, PI * 2); g.fill(); g.fillStyle = '#070618'; g.beginPath(); g.arc(cx, cy, 38, 0, PI * 2); g.fill();
      g.fillStyle = '#fff'; for (let k = 0; k < 14; k++) { const a = k * 2.4 + i, r = 34 * Math.sqrt((k + 1) / 15); g.fillRect(cx + Math.cos(a) * r, cy + Math.sin(a) * r, k % 4 ? 2 : 4, k % 4 ? 2 : 4); }
      if (i % 2) { g.fillStyle = ['#ff8a5a', '#7ae0ff'][i >> 1]; g.beginPath(); g.arc(cx + 10, cy + 9, 13, 0, PI * 2); g.fill(); g.strokeStyle = '#fff8'; g.lineWidth = 3; g.beginPath(); g.ellipse(cx + 10, cy + 9, 23, 6, -0.4, 0, PI * 2); g.stroke(); g.lineWidth = 5; g.strokeStyle = dark; } }
  } else if (P === 'grandma') { for (let x = 32; x < w; x += 128) { g.fillStyle = '#ffffff30'; g.fillRect(x + 44, top, 40, ph); }
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const cx = x * 128 + (y % 2) * 64 + 32, cy = top + (y + 0.5) * ph / 4; g.strokeStyle = '#6a8a4a'; g.lineWidth = 4; g.beginPath(); g.moveTo(cx, cy); g.quadraticCurveTo(cx + 13, cy + 15, cx + 4, cy + 32); g.stroke(); g.fillStyle = '#6a8a4a'; g.beginPath(); g.ellipse(cx + 17, cy + 19, 10, 5, -0.6, 0, PI * 2); g.fill();
      g.fillStyle = light; for (let k = 0; k < 6; k++) { g.beginPath(); g.arc(cx + Math.cos(k * PI / 3) * 10, cy + Math.sin(k * PI / 3) * 10, 8, 0, PI * 2); g.fill(); } g.fillStyle = '#ffe9a0'; g.beginPath(); g.arc(cx, cy, 6, 0, PI * 2); g.fill(); }
  } else { g.fillStyle = light; for (let x = 0; x < w; x += 128) g.fillRect(x, top, 2, ph); g.fillStyle = '#8a806a30'; [[70, 0.8, 34], [300, 0.7, 50], [420, 0.9, 26]].forEach(([x, y, r]) => { g.beginPath(); g.ellipse(x, top + y * ph, r, r * 0.4, 0, 0, PI * 2); g.fill(); }); }
  g.restore();
  // ----- under the rail: panels, or tiles in a kitchen
  box(1, 0, W.low);
  if (P === 'hell') { g.strokeStyle = '#8a7a6a'; g.lineWidth = 3; for (let y = 0; y < 3; y++) for (let x = 0; x < 9; x++) g.strokeRect(x * 64 - (y % 2) * 32, Y(1) + y * 44, 64, 44); }
  else if (P === 'candy') { g.save(); g.beginPath(); g.rect(0, Y(1), w, h); g.clip(); g.fillStyle = '#fff'; for (let x = -128; x < w + 128; x += 64) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + 32, h); g.lineTo(x + 32 + 128, Y(1)); g.lineTo(x + 128, Y(1)); g.fill(); } g.restore(); }
  else for (let x = 0; x < w; x += 128) { g.strokeStyle = mix(W.low, '#000000', 0.4); g.lineWidth = 5; g.strokeRect(x + 14, Y(0.84), 100, Y(0.34) - Y(0.84)); g.strokeStyle = mix(W.low, '#ffffff', 0.25); g.lineWidth = 2; g.strokeRect(x + 18, Y(0.84) + 4, 100, Y(0.34) - Y(0.84)); }
  box(1.07, 0.97, W.trim); box(0.97, 0.945, mix(W.trim, '#000000', 0.55)); box(0.2, 0, mix(W.trim, '#000000', 0.25)); box(0.225, 0.2, W.trim); box(3.4, 3.2, W.trim); box(3.2, 3.16, mix(W.trim, '#000000', 0.5));
  return texOf(cv);
}
// one square of floor in greys: the square's own colour does the rest
function floorTex(kind) {
  const n = 256, [cv, g] = canvas(n, n); g.fillStyle = '#e2e2e2'; g.fillRect(0, 0, n, n);
  if (kind === 'swirl') { g.strokeStyle = '#b8b8b8'; g.lineWidth = 9; for (const [x, y, d] of [[64, 64, 1], [192, 64, -1], [64, 192, -1], [192, 192, 1]]) { g.beginPath(); for (let a = 0; a < 11; a += 0.25) g.lineTo(x + Math.cos(a * d) * a * 4.4, y + Math.sin(a * d) * a * 4.4); g.stroke(); } }
  else if (kind === 'water') { g.strokeStyle = '#ffffff'; g.lineWidth = 5; for (let y = 0; y < 5; y++) { g.beginPath(); for (let x = 0; x <= n; x += 8) g.lineTo(x, y * 51 + 26 + Math.sin(x / n * PI * 4 + y * 2) * 13); g.stroke(); } }
  else if (kind === 'plate') { g.fillStyle = '#c4c4c4'; for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { g.save(); g.translate(x * 32 + 16, y * 32 + 16); g.rotate((x + y) % 2 ? 0.8 : -0.8); g.fillRect(-10, -3, 20, 6); g.restore(); } g.fillStyle = '#fff'; for (const x of [22, 234]) for (const y of [22, 234]) { g.beginPath(); g.arc(x, y, 7, 0, PI * 2); g.fill(); } }
  else if (kind === 'tile') { const l = g.createLinearGradient(0, 0, n, n); l.addColorStop(0, '#ffffff'); l.addColorStop(0.5, '#dedede'); l.addColorStop(1, '#c6c6c6'); g.fillStyle = l; g.fillRect(0, 0, n, n); }
  else for (let i = 0; i < 900; i++) { g.fillStyle = i % 2 ? '#d0d0d0' : '#ececec'; g.fillRect((i * 73) % n, (i * 151) % n, 3, 3); }
  g.strokeStyle = '#7c7c7c'; g.lineWidth = 7; g.strokeRect(0, 0, n, n); g.strokeStyle = '#ffffff90'; g.lineWidth = 3; g.strokeRect(7, 7, n - 14, n - 14);
  return texOf(cv);
}
// the name of every square, painted on it: what the sitter calls out is what a friend reads at their own feet
function nameTex() {
  const q = 96, rows = NZ - START, [cv, g] = canvas(COLS * q, rows * q); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '800 40px Oxanium, sans-serif';
  for (let r = 0; r < rows; r++) for (let c = 0; c < COLS; c++) { g.save(); g.translate((c + 0.5) * q, (rows - 1 - r + 0.5) * q); g.scale(0.92, 1.35); g.fillText(squareName(r + START, c), 0, 2); g.restore(); }
  return texOf(cv, false);
}
// an open door with light behind it, in greys (the light's own colour does the rest)
function doorTex() {
  const [cv, g] = canvas(192, 306), l = g.createLinearGradient(0, 0, 0, 306); l.addColorStop(0, '#c8c8c8'); l.addColorStop(0.55, '#ffffff'); l.addColorStop(1, '#f4f4f4'); g.fillStyle = l; g.fillRect(0, 0, 192, 306);
  g.fillStyle = '#d2d2d2'; g.beginPath(); g.moveTo(70, 200); g.lineTo(130, 200); g.lineTo(192, 306); g.lineTo(0, 306); g.fill(); g.fillStyle = '#ffffff'; g.fillRect(74, 96, 52, 104);
  g.fillStyle = '#6e6e6e'; g.beginPath(); g.moveTo(0, 0); g.lineTo(58, 22); g.lineTo(58, 270); g.lineTo(0, 306); g.fill(); g.strokeStyle = '#4a4a4a'; g.lineWidth = 4; for (const [a, b] of [[34, 128], [150, 252]]) { g.beginPath(); g.moveTo(11, a); g.lineTo(46, a + 11); g.lineTo(46, b); g.lineTo(11, b + 8); g.closePath(); g.stroke(); }
  g.fillStyle = '#e8e8e8'; g.beginPath(); g.arc(49, 156, 6, 0, PI * 2); g.fill(); return texOf(cv, false);
}
// the painted-on door, as it looks to anybody sober: house paint, drips and a big red cross
function fakeTex() {
  const [cv, g] = canvas(192, 306); g.strokeStyle = '#6a4a30'; g.lineWidth = 11; g.lineJoin = 'round'; g.beginPath(); g.moveTo(17, 300); g.lineTo(14, 14); g.lineTo(177, 18); g.lineTo(174, 298); g.stroke();
  g.fillStyle = '#b98a5a66'; g.fillRect(20, 20, 150, 278); g.fillStyle = '#6a4a30'; g.beginPath(); g.arc(146, 165, 9, 0, PI * 2); g.fill(); for (const [x, y, k] of [[40, 24, 46], [101, 24, 74], [138, 24, 32]]) { g.fillRect(x, y, 6, k); g.beginPath(); g.arc(x + 3, y + k, 5, 0, PI * 2); g.fill(); }
  g.strokeStyle = '#e02a1c'; g.lineWidth = 19; g.lineCap = 'round'; g.beginPath(); g.moveTo(42, 82); g.lineTo(150, 232); g.moveTo(152, 80); g.lineTo(40, 234); g.stroke(); return texOf(cv, false);
}
function signTex() { const [cv, g] = canvas(192, 72); g.fillStyle = '#0c5c30'; g.fillRect(0, 0, 192, 72); g.strokeStyle = '#d8ffe4'; g.lineWidth = 5; g.strokeRect(5, 5, 182, 62); g.fillStyle = '#eafff0'; g.font = '900 47px Oxanium, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('EXIT', 96, 39); return texOf(cv, false); }

// ----- the shaders -----
const HEAD = `uniform float uT; uniform float uAmp; varying vec3 vWP; varying vec3 vWN;
vec3 btSway(vec3 p) { // where the trip has moved this point of the hallway to
  float a = uAmp; return p + vec3(a * (p.x * 0.09 * sin(uT * 1.5 + p.z * 0.5) + 0.55 * sin(uT * 1.1 + p.z * 0.75 + p.y * 1.2)),
    a * 0.42 * sin(uT * 1.8 + p.x * 0.8 + p.z * 0.6), a * 0.4 * sin(uT * 1.3 + p.x * 0.7 + p.y * 1.4)); }
`;
const PROJECT = `vec4 btW = vec4(transformed, 1.0); vWN = normal;
#ifdef USE_INSTANCING
  btW = instanceMatrix * btW; vWN = mat3(instanceMatrix) * normal;
#endif
  vWN = mat3(modelMatrix) * vWN; btW = modelMatrix * btW; vWP = btW.xyz; btW.xyz = btSway(btW.xyz);
  vec4 mvPosition = viewMatrix * btW; gl_Position = projectionMatrix * mvPosition;`;
const FRAG = `uniform float uT; uniform float uTrip; uniform sampler2D uTex; uniform sampler2D uName; uniform vec3 uGlow; uniform vec3 uPit; varying vec3 vWP; varying vec3 vWN;
vec3 btHue(vec3 c, float a) { const vec3 k = vec3(0.57735); float co = cos(a); return max(vec3(0.0), c * co + cross(k, c) * sin(a) + k * dot(k, c) * (1.0 - co)); }
float btShade(vec3 n) { return 0.51 + 0.27 * n.y + 0.27 * max(0.0, dot(n, vec3(0.3, 0.81, 0.5))); }
float btLamp(vec3 p) { vec3 d = vec3(abs(p.x) - 3.5, p.y - 3.3, mod(-p.z - 2.0, 8.0) - 4.0); return 0.42 + 1.05 / (1.0 + dot(d, d) * 0.12); }
`;
const PAINT = {
  wall: `vec2 uv = (abs(vWN.x) > 0.5 ? vec2(vWP.z, vWP.y) : vec2(vWP.x, vWP.y)) / vec2(4.0, ${CEIL.toFixed(1)});
    uv.x += uTrip * (0.035 * sin(uv.y * 8.0 + uT * 1.2 + uv.x * 3.0)); uv.y = clamp(uv.y + uTrip * 0.012 * sin(uv.x * 18.0 + uT * 1.6), 0.004, 0.996);
    vec3 pc = texture2D(uTex, uv).rgb; float paper = smoothstep(0.32, 0.36, uv.y) * (1.0 - smoothstep(0.9, 0.94, uv.y)) * uTrip;
    pc = mix(pc, btHue(pc, 0.8 * sin(uT * 0.45 + vWP.z * 0.22 + vWP.y * 0.5)), paper);
    float wv = sin(vWP.y * 5.0 + 2.2 * sin((vWP.x + vWP.z) * 0.9 + uT * 0.5) + uT * 0.9); pc += uGlow * smoothstep(0.93, 1.0, wv) * 0.22 * paper;
    diffuseColor.rgb = pc * btLamp(vWP) * mix(0.62, 1.0, smoothstep(0.0, 0.7, vWP.y)) * btShade(vWN);`,
  floor: `if (vWN.y > 0.5) { vec2 uv = vec2(vWP.x, vWP.z) * 0.5 + 0.5; vec2 q = uv + uTrip * 0.03 * vec2(sin(uv.y * 5.0 + uT), sin(uv.x * 5.0 - uT * 1.1)); vec3 f = texture2D(uTex, q).rgb; vec2 e = abs(fract(uv) - 0.5);
      if (max(e.x, e.y) > 0.45) f = texture2D(uTex, uv).rgb;
      diffuseColor.rgb *= f; vec2 nu = vec2((vWP.x + ${(COLS * S / 2).toFixed(1)}) / ${(COLS * S).toFixed(1)}, (-vWP.z - ${(START * S - S / 2).toFixed(1)}) / ${((NZ - START) * S).toFixed(1)});
      if (nu.y > 0.0) { float nm = texture2D(uName, nu).a; float lum = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(lum > 0.34 ? 0.03 : 0.95), nm * 0.72); }
      diffuseColor.rgb *= btLamp(vWP) * 1.08; }
    else diffuseColor.rgb = mix(diffuseColor.rgb * 0.75 * btShade(vWN), uPit, clamp(-vWP.y / ${DEEP.toFixed(1)}, 0.0, 1.0));`,
  frame: 'diffuseColor.rgb *= btLamp(vWP) * 1.05 * btShade(vWN);',
  body: '',
};
const CEILING = `vec3 cd = vec3(abs(vWP.x) - 3.5, 0.0, mod(-vWP.z - 2.0, 8.0) - 4.0); float lamp = (1.0 - smoothstep(1.02, 1.08, abs(cd.x))) * (1.0 - smoothstep(0.48, 0.54, abs(cd.z)));
    vec2 gr = abs(fract(vec2(vWP.x + 1.0, vWP.z + 1.0) * 0.5) - 0.5); float line = smoothstep(0.47, 0.49, max(gr.x, gr.y));
    float rim = 0.55 + 1.1 / (1.0 + dot(cd, cd) * 0.5); vec3 cc = diffuseColor.rgb * rim * 0.62 * (1.0 - 0.35 * line);
    float sw = sin(length(cd.xz) * 3.2 - uT * 1.6); cc += uGlow * uTrip * 0.1 * smoothstep(0.55, 1.0, sw);
    diffuseColor.rgb = mix(cc, mix(vec3(1.0), uGlow, 0.35 * uTrip) * 1.15, lamp);`;
const PIT = `vec2 pq = fract(vWP.xz * 0.5 + 0.5) - 0.5; float pr = length(pq), pa = atan(pq.y, pq.x); float ps = sin(pa * 3.0 + pr * 22.0 + uT * 2.6);
    diffuseColor.rgb = mix(uPit, uGlow, uTrip * 0.5 * smoothstep(0.35, 1.0, ps) * (1.0 - smoothstep(0.1, 0.62, pr)));`;

// A material that sways with the hallway. kind: wall, floor, frame, body, ceil, pit or door (only sways).
function hallMat(mat, kind, U) {
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = HEAD + (kind === 'body' ? 'attribute float aPart; attribute float aTint; attribute vec2 aAnim;\n' : '') + sh.vertexShader.replace('#include <project_vertex>', PROJECT);
    if (kind === 'body') sh.vertexShader = sh.vertexShader.replace('#include <color_vertex>', `vColor = vec4(color, 1.0);
      #ifdef USE_INSTANCING_COLOR
        vColor.rgb = mix(color, color * instanceColor.rgb, aTint);
      #endif`).replace('#include <begin_vertex>', `vec3 transformed = position; { float sw = sin(aAnim.x) * 0.75 * aAnim.y, a = 0.0, py = 0.0;
        if (aPart > 0.5 && aPart < 2.5) { a = aPart < 1.5 ? sw : -sw; py = 0.68; } else if (aPart > 3.5 && aPart < 5.5) { a = (aPart < 4.5 ? -sw : sw) * 0.8; py = 1.2; }
        if (a != 0.0) { float c = cos(a), s = sin(a), y = transformed.y - py, z = transformed.z; transformed.y = py + y * c - z * s; transformed.z = y * s + z * c; }
        if (aPart > 2.5 && aPart < 3.5) transformed.x += sin(uT * 2.6 + aAnim.x * 0.5 + transformed.z * 2.6) * transformed.z * 0.32;
        if (aPart > 5.5) transformed.y += sin(aAnim.x * 2.0) * 0.03 * aAnim.y; }`);
    if (kind === 'door') return;
    sh.fragmentShader = FRAG + sh.fragmentShader;
    if (kind === 'body') sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { float near = length(vWP - cameraPosition); if (near < 1.5) { vec2 px = mod(floor(gl_FragCoord.xy), 4.0); float th = fract((px.x * 5.0 + px.y * 7.0 + 0.5) / 16.0); if (th > smoothstep(0.75, 1.5, near)) discard; } diffuseColor.rgb *= btLamp(vWP + vec3(0.0, 0.5, 0.0)) * 1.1 * (0.12 + btShade(normalize(vWN))); }`); // a friend right in front of your nose is see-through: a view is never all friend
    else sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\n{ ${kind === 'ceil' ? CEILING : kind === 'pit' ? PIT : PAINT[kind]} }`);
  };
  mat.customProgramCacheKey = () => 'bt2-' + kind; return mat;
}

// ----- friends: lizards, and what they really are -----
// aPart: 0 stays, 1 and 2 legs, 3 tail, 4 and 5 arms, 6 head. aTint: how much of the player's own colour a piece takes.
function piece(geo, color, tint, part, [x, y, z], { r = [0, 0, 0], s = [1, 1, 1] } = {}) {
  const g = geo; g.deleteAttribute('uv');
  g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(...s)));
  const n = g.attributes.position.count, c = new THREE.Color(color), col = new Float32Array(n * 3); for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aTint', new THREE.BufferAttribute(new Float32Array(n).fill(tint), 1)); g.setAttribute('aPart', new THREE.BufferAttribute(new Float32Array(n).fill(part), 1)); return g;
}
const joined = list => { const m = mergeGeometries(list, false); list.forEach(g => g.dispose()); return m; };
const sph = (r, a = 11, b = 8) => new THREE.SphereGeometry(r, a, b), cap = (r, l) => new THREE.CapsuleGeometry(r, l, 3, 8), cone = (r, h, n = 6) => new THREE.ConeGeometry(r, h, n), box = (x, y, z) => new THREE.BoxGeometry(x, y, z);
function lizardGeo() { // it looks along -z
  const L = [], W = '#ffffff', B = '#f3efcf', dark = '#a8a8a8', p = (...a) => L.push(piece(...a));
  p(cap(0.26, 0.46), W, 1, 0, [0, 1.0, 0.02]); p(sph(0.23), B, 0.15, 0, [0, 0.95, -0.12], { s: [0.86, 1.6, 0.72] }); for (let i = 0; i < 4; i++) p(box(0.3 - i * 0.025, 0.018, 0.02), '#cfc79c', 0.15, 0, [0, 0.76 + i * 0.13, -0.275 + Math.abs(i - 1.4) * 0.018]);
  p(cap(0.15, 0.16), W, 1, 0, [0, 1.42, -0.02]);
  p(sph(0.235), W, 1, 6, [0, 1.66, -0.03], { s: [1, 0.86, 1.12] }); p(sph(0.17), W, 1, 6, [0, 1.6, -0.3], { s: [1, 0.62, 1.5] }); p(sph(0.155), B, 0.15, 6, [0, 1.535, -0.28], { s: [0.98, 0.42, 1.5] });
  for (const s of [-1, 1]) { p(sph(0.105), W, 1, 6, [s * 0.15, 1.82, -0.08]); p(sph(0.082), '#fff27a', 0, 6, [s * 0.175, 1.835, -0.125]); p(sph(0.05, 8, 6), '#111111', 0, 6, [s * 0.187, 1.84, -0.185], { s: [0.42, 1, 0.6] }); p(sph(0.02, 6, 5), dark, 1, 6, [s * 0.055, 1.66, -0.535]); }
  for (let i = 0; i < 7; i++) p(cone(0.055, 0.17 - Math.abs(i - 2.5) * 0.014, 4), '#ff5fa2', 0.2, i < 2 ? 6 : 0, [0, [1.93, 1.86, 1.62, 1.42, 1.2, 0.98, 0.78][i], [-0.02, 0.16, 0.2, 0.2, 0.29, 0.3, 0.27][i]], { r: [[0, 0.7, 1, 1.2, 1.3, 1.5, 1.8][i], 0, 0] });
  for (let i = 0; i < 6; i++) p(sph(0.17 - i * 0.023, 10, 8), W, 1, 3, [0, 0.66 - [0, 0.16, 0.29, 0.38, 0.41, 0.36][i], 0.24 + i * 0.165], { s: [1, 0.95, 1.35] });
  for (const s of [-1, 1]) { const l = s < 0 ? 1 : 2, a = s < 0 ? 4 : 5;
    p(cap(0.115, 0.14), W, 1, l, [s * 0.16, 0.58, 0]); p(cap(0.07, 0.24), W, 1, l, [s * 0.16, 0.27, 0.03], { r: [-0.15, 0, 0] }); for (let t = -1; t <= 1; t++) p(cap(0.036, 0.13), dark, 1, l, [s * 0.16 + t * 0.065, 0.045, -0.1], { r: [PI / 2, 0, -t * 0.3] });
    p(cap(0.062, 0.2), W, 1, a, [s * 0.3, 1.15, -0.04], { r: [0.35, 0, s * 0.5] }); p(cap(0.052, 0.17), W, 1, a, [s * 0.35, 0.98, -0.2], { r: [1.15, 0, 0] }); for (let t = -1; t <= 1; t++) p(cone(0.024, 0.11), dark, 1, a, [s * 0.35 + t * 0.045, 0.93, -0.35], { r: [-PI / 2, 0, -t * 0.35] }); }
  p(box(0.09, 0.09, 0.05), '#e8332a', 0, 0, [0, 1.36, -0.185]); for (const s of [-1, 1]) p(cone(0.085, 0.13, 4), '#e8332a', 0, 0, [s * 0.09, 1.36, -0.18], { r: [0, 0, s * PI / 2] }); // dressed for the party
  return joined(L);
}
function humanGeo() {
  const L = [], W = '#ffffff', skin = '#d9a07a', hair = '#3a2a22', jean = '#2f3a52', p = (...a) => L.push(piece(...a));
  p(cap(0.23, 0.36), W, 1, 0, [0, 1.12, 0], { s: [1.12, 1, 0.8] }); p(sph(0.21), skin, 0, 6, [0, 1.68, 0], { s: [0.95, 1.1, 1] }); p(sph(0.225), hair, 0, 6, [0, 1.745, 0.035], { s: [1, 0.95, 1] }); p(sph(0.035, 8, 6), skin, 0, 6, [0, 1.66, -0.21]);
  for (const s of [-1, 1]) { const l = s < 0 ? 1 : 2, a = s < 0 ? 4 : 5; p(sph(0.032, 8, 6), '#111111', 0, 6, [s * 0.075, 1.71, -0.19]); p(cap(0.1, 0.54), jean, 0, l, [s * 0.12, 0.45, 0]); p(box(0.15, 0.1, 0.3), '#f2f2f2', 0, l, [s * 0.12, 0.05, -0.05]); p(cap(0.068, 0.2), W, 1, a, [s * 0.32, 1.2, 0], { r: [0, 0, s * 0.2] }); p(cap(0.052, 0.24), skin, 0, a, [s * 0.36, 0.94, -0.03]); }
  return joined(L);
}
// your own two hands at the bottom of your view, which is how you know that you are a lizard as well
function handsGeo(lizard) {
  const L = [], c = lizard ? '#ffffff' : '#d9a07a', t = lizard ? 1 : 0, p = (...a) => L.push(piece(...a));
  for (const s of [-1, 1]) { const a = s < 0 ? 4 : 5; p(cap(0.05, 0.3), lizard ? c : '#ffffff', 1, a, [s * 0.36, -0.36, -0.4], { r: [1.05, 0, s * 0.18] }); p(sph(0.062, 12, 8), c, t, a, [s * 0.32, -0.25, -0.58], { s: [1, 0.62, 1.15] });
    for (let k = -1; k <= 1; k++) { p(cap(0.02, 0.085), c, t, a, [s * 0.32 + k * 0.045, -0.235, -0.67], { r: [-PI / 2 + 0.15, 0, -k * 0.3] }); if (lizard) p(cone(0.017, 0.055), '#fff6c8', 0, a, [s * 0.32 + k * 0.063, -0.226, -0.75], { r: [-PI / 2 + 0.15, 0, -k * 0.3] }); }
    if (lizard) for (let k = 0; k < 3; k++) p(cone(0.02, 0.06, 4), '#ff5fa2', 0.2, a, [s * (0.375 - k * 0.018), -0.32 + k * 0.032, -0.36 - k * 0.075], { r: [-0.4, 0, 0] }); }
  return joined(L);
}

// Everything the views draw, made once: `lie` and `real` are two whole hallways (only one is shown to a view), and dress(W)
// puts the lying one into a universe. fill(set, grid, painted) lays a grid out in it.
export function makeHallArt({ keep, scene, n }) {
  const Ut = { value: 0 }, black = new THREE.Color(0), names = keep(nameTex());
  const uni = trip => ({ uT: Ut, uAmp: { value: 0 }, uTrip: { value: trip }, uTex: { value: null }, uName: { value: names }, uGlow: { value: new THREE.Color(1, 1, 1) }, uPit: { value: black.clone() } });
  const frameGeo = keep(joined([[0.26, 2.4, 0.9, -0.87, 1.2, 0, 0.62], [0.26, 2.4, 0.9, 0.87, 1.2, 0, 0.62], [S, CEIL - 2.4, 0.9, 0, 2.4 + (CEIL - 2.4) / 2, 0, 0.55], [0.2, 2.5, 0.06, -0.8, 1.25, 0.47, 1], [0.2, 2.5, 0.06, 0.8, 1.25, 0.47, 1], [2, 0.24, 0.1, 0, 2.5, 0.48, 1], [1.5, 0.05, 1, 0, 0.02, 0, 0.8]].map(([w, h, d, x, y, z, k]) => { const g = new THREE.BoxGeometry(w, h, d).translate(x, y, z), c = new Float32Array(g.attributes.position.count * 3).fill(k); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; })));
  const floorGeo = keep(new THREE.BoxGeometry(S, DEEP, S, 2, 1, 2).translate(0, -DEEP / 2, 0)), wallGeo = keep(new THREE.BoxGeometry(1, 1, 1, 2, 5, 2).translate(0, 0.5, 0));
  const doorGeo = keep(new THREE.PlaneGeometry(1.48, 2.36, 2, 3).translate(0, 1.18, 0)), signGeo = keep(new THREE.PlaneGeometry(0.98, 0.38).translate(0, 2.92, 0.5)), flat = keep(new THREE.PlaneGeometry(COLS * S + 4, NZ * S + 12, 10, 24));
  const dTex = keep(doorTex()), fTex = keep(fakeTex()), sTex = keep(signTex());
  const mk = trip => {
    const U = uni(trip), bas = (kind, o, u = U) => keep(hallMat(new THREE.MeshBasicMaterial(o || {}), kind, u)), Uw = { ...U, uTex: { value: null } }, Uf = { ...U, uTex: { value: null } };
    const im = (g, m, k, order) => { const x = new THREE.InstancedMesh(g, m, k); x.frustumCulled = false; x.count = 0; x.renderOrder = order; x.setColorAt(0, black); x.instanceColor.array.fill(1); scene.add(x); return x; };
    const M = { wall: bas('wall', {}, Uw), floor: bas('floor', {}, Uf), frame: bas('frame', { vertexColors: true }), door: bas('door', { map: dTex, fog: false }), sign: bas('door', { map: sTex, fog: false }), fake: trip ? null : bas('door', { map: fTex, transparent: true, depthWrite: false }) };
    // drawn from what hides most to what is hidden most: walls and doors, floor, ceiling, the pit
    const rooms = Array.from({ length: ROOMS }, () => { const o = { wall: im(wallGeo, M.wall, 64, 1), frame: im(frameGeo, M.frame, 3, 1), door: im(doorGeo, M.door, 3, 1), sign: im(signGeo, M.sign, 3, 1), floor: im(floorGeo, M.floor, (ROOM + 1 + START) * COLS, 2) }; if (M.fake) o.fake = im(doorGeo, M.fake, 3, 3); return o; });
    const ceil = new THREE.Mesh(flat, bas('ceil', { side: THREE.DoubleSide })), pit = new THREE.Mesh(flat, bas('pit')); ceil.rotation.x = PI / 2; ceil.position.set(0, CEIL, -NZ / 2 * S); pit.rotation.x = -PI / 2; pit.position.set(0, -3.2, -NZ / 2 * S); pit.scale.setScalar(1.3); ceil.renderOrder = 2; pit.renderOrder = 3; scene.add(ceil, pit);
    return { U, Uw, Uf, M, ceil, pit, rooms: rooms.map(o => Object.values(o)), by: rooms };
  };
  const lie = mk(1), real = mk(0), kept = new Map();
  function setW(s, W) {
    const tex = (k, f) => { if (!kept.has(k)) kept.set(k, keep(f())); return kept.get(k); }; // a universe's papers are painted once a game
    s.W = W; s.Uw.uTex.value = tex('w' + W.pat, () => wallTex(W)); s.Uf.uTex.value = tex('f' + W.rug, () => floorTex(W.rug));
    s.U.uAmp.value = W.amp; s.U.uGlow.value.setHex(W.glow); s.U.uPit.value.setHex(W.pit); s.M.frame.color.set(W.trim); s.ceil.material.color.setHex(W.ceil);
  }
  setW(real, SOBER); setW(lie, WORLDS[0]);

  // ----- friends -----
  // One list for both looks, written anew for each view: only who that view can see (see `show`).
  const Ub = uni(1), Uh = uni(0), N = Math.max(1, n), anim = new THREE.InstancedBufferAttribute(new Float32Array(N * 2), 2).setUsage(THREE.DynamicDrawUsage), tint = new THREE.InstancedBufferAttribute(new Float32Array(N * 3).fill(1), 3).setUsage(THREE.DynamicDrawUsage);
  const crowd = (geo, U) => { geo.setAttribute('aAnim', anim); const x = new THREE.InstancedMesh(keep(geo), keep(hallMat(new THREE.MeshBasicMaterial({ vertexColors: true }), 'body', U)), N); x.instanceColor = tint; x.frustumCulled = false; x.count = 0; scene.add(x); return x; };
  const lizards = crowd(lizardGeo(), Ub), people = crowd(humanGeo(), Uh); people.instanceMatrix = lizards.instanceMatrix.setUsage(THREE.DynamicDrawUsage); // the same friends, seen two ways
  // hands: one pair a view, over everything (their depth is squeezed to the front, so no wall ever cuts them off)
  const pair = lizard => { const m = keep(new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })), g = keep(handsGeo(lizard)), H = { uMe: { value: new THREE.Color(1, 1, 1) }, uA: { value: new THREE.Vector2() } };
    m.onBeforeCompile = sh => { Object.assign(sh.uniforms, H); sh.vertexShader = 'uniform vec3 uMe; uniform vec2 uA; attribute float aPart; attribute float aTint; varying vec3 vN;\n' + sh.vertexShader.replace('#include <color_vertex>', 'vColor = vec4(mix(color, color * uMe, aTint), 1.0);')
      .replace('#include <begin_vertex>', 'vec3 transformed = position * vec3(1.04, 1.0, 1.0) + vec3(0.0, -0.045, -0.06); vN = normal; { float k = aPart < 4.5 ? 1.0 : -1.0; transformed.y += sin(uA.x) * k * 0.035 * uA.y; transformed.z += sin(uA.x) * k * 0.07 * uA.y; }')
      .replace('#include <project_vertex>', '#include <project_vertex>\n gl_Position.z = gl_Position.z * 0.02 - 0.97 * gl_Position.w;'); // (lit from over the shoulder: these never leave the camera)
      sh.fragmentShader = 'varying vec3 vN;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n { vec3 n = normalize(vN); diffuseColor.rgb *= 0.6 + 0.22 * n.y + 0.36 * max(0.0, dot(n, vec3(0.3, 0.81, 0.5))); }'); };
    m.customProgramCacheKey = () => 'bt2-hands'; const x = new THREE.Mesh(g, m); x.frustumCulled = false; x.renderOrder = 0; x.matrixAutoUpdate = false; x.H = H; scene.add(x); return x; };
  const claws = pair(true), hands = pair(false);

  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
  const roomAt = r => Math.max(0, Math.min(ROOMS - 1, Math.floor((r - START) / (ROOM + 1)))), OPEN = 0.62; // (within this much of a door wall, both sides of it count)
  const front = z => roomAt(Math.ceil(-z / S + OPEN)), behind = z => roomAt(Math.ceil(-z / S - OPEN)); // the rooms seen from z: the one ahead, and the one still being left
  return { lie, real, lizards, people, claws, hands, front, behind, tick(t) { Ut.value = t; }, swell(k) { lie.U.uAmp.value = Ub.uAmp.value = lie.W.amp * k; }, dress(W) { setW(lie, W); Ub.uGlow.value.setHex(W.glow); },
    // what a view from z draws: one of the two hallways, the room or two it can see of it, and the friends in there
    // (list: { m: matrix, z, col: a THREE.Color, ph, sp }, skip: the friend whose own eyes these are)
    show(truth, z, list, skip) {
      const a = behind(z), b = front(z), k0 = Math.min(a, b), k1 = Math.max(a, b);
      for (const s of [lie, real]) { const on = (s === real) === truth; s.ceil.visible = s.pit.visible = on; for (let k = 0; k < ROOMS; k++) for (const m of s.rooms[k]) m.visible = on && k >= k0 && k <= k1 && m.count > 0; }
      let q = 0; for (const f of list) { if (f === skip || f.z > z + 1 || front(f.z) < k0 || behind(f.z) > k1) continue; lizards.setMatrixAt(q, f.m); tint.setXYZ(q, f.col.r, f.col.g, f.col.b); anim.setXY(q++, f.ph, f.sp); }
      lizards.count = people.count = q; lizards.visible = q > 0 && !truth; people.visible = q > 0 && truth; if (q) { lizards.instanceMatrix.needsUpdate = true; tint.needsUpdate = true; anim.needsUpdate = true; }
    },
    // cells(r, c): 'floor' | 'hole' | 'wall' | 'door' | 'exit'; fake(r, c): a door that is only painted on (the real hallway shows the paint)
    fill(s, cells, { xOf, zOf, doorRow, fake = null }) {
      const W = s.W; for (const o of s.rooms) for (const m of o) m.count = 0;
      const put = (m, M4) => { m.setMatrixAt(m.count, M4); return m.count++; }, wall = (r, x, z, sx, sz) => put(s.by[roomAt(r)].wall, _m.compose(_p.set(x, 0, z), _q.identity(), _s.set(sx, CEIL, sz)));
      for (let r = -1; r <= NZ; r++) {
        wall(r, xOf(-1), zOf(r), S, S); wall(r, xOf(COLS), zOf(r), S, S);
        if (r < 0 || r === NZ) { for (let c = 0; c < COLS; c++) wall(r, xOf(c), zOf(r), S, S); continue; }
        const o = s.by[roomAt(r)], dr = doorRow(r);
        for (let c = 0; c < COLS; c++) {
          const t = cells(r, c), x = xOf(c), z = zOf(r);
          if (t === 'wall') { if (dr) wall(r, x, z, S, 0.9); else wall(r, x, z, 1.3, 1.3); }
          if (t !== 'hole') o.floor.setColorAt(put(o.floor, _m.makeTranslation(x, 0, z)), _c.setHex((r + c) % 2 ? W.floorA : W.floorB));
          if (t === 'door' || t === 'exit') { _m.makeTranslation(x, 0, z); put(o.frame, _m); o.door.setColorAt(put(o.door, _m), _c.setHex(t === 'exit' ? 0x7dff9a : W.glow)); if (t === 'exit') put(o.sign, _m); }
          if (o.fake && fake && fake(r, c)) put(o.fake, _m.makeTranslation(x, 0, z + 0.47));
        }
      }
      for (const o of s.rooms) for (const m of o) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
    },
    dispose() { for (const s of [lie, real]) for (const o of s.rooms) for (const m of o) m.dispose(); lizards.dispose(); people.dispose(); kept.clear(); },
  };
}
