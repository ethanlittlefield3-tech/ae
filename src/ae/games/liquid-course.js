// ---------- LIQUID: the mountain itself. Pure maths, no three.js, so it can be checked without a browser ----------
// The course runs down +s (the game draws s as -z). x is across. Everything is laid out for a 1700-unit mountain and
// scaled to the asked length (k), so a short test course has the same sections in the same order.
//   base(s)      the mountain's long profile: a table of slopes, flat at the summit, the road and the bowl
//   c(s)         the creek: a winding gully down the whole mountain that ends in the punch bowl
//   h(x, s)      the ground: profile, cliffs (sheer on the ridges, rapids or a waterfall in the creek), the gully,
//                the valley tilting toward the creek, bumps, the side walls and the ski jumps
//   g(x, s)      what a racer stands on: the ground, or the creek's water where the water is above it
//   surf(x, s)   what that ground is made of (snow, ice, rock, hot rock, dirt, road, grass, water, wood)
// The valley is narrow on purpose (76 across): the camera rides low behind the pack, so what is out at the sides has to fit.
export const S = { SNOW: 0, ICE: 1, ROCK: 2, HOT: 3, DIRT: 4, ROAD: 5, GRASS: 6, WATER: 7, WOOD: 8 };
export const SURF_NAMES = ['snow', 'ice', 'rock', 'hot', 'dirt', 'road', 'grass', 'water', 'wood'];
export const GW = 6, GD = 2.4, WALL = 38, SKIX = 18, SKIW = 10, CHUTE = 29.5;
const LEN0 = 1700;
// [id, name on the TV, start (at 1700), slope, creek offset, creek swing, the tip the TV shows]
const SEC = [
  ['summit', 'THE SUMMIT', 0, 0.06, 0, 0, ''],
  ['snow', 'THE SNOWFIELD', 30, 0.24, 0, 17, 'water drags in snow. ice flies. try the ice chutes'],
  ['pines', 'THE PINES', 232, 0.3, 0, 21, 'ride the creek, or cut through the trees'],
  ['road', 'THE ROAD', 468, 0.0, 0, 21, 'storm drains are a shortcut. water only'],
  ['creek', 'THE CREEK', 492, 0.28, 0, 19, 'watch for the plow behind you'],
  ['hot', 'HOT ROCKS', 702, 0.27, 4, 18, 'hot rock boils water. go ice. mind the goats'],
  ['drop', 'THE BIG DROP', 930, 0.27, -17, 4, 'land in the water'],
  ['ski', 'THE SKI RUN', 950, 0.31, -21, 3, 'ice it down the piste. hit the jumps'],
  ['village', 'THE VILLAGE', 1262, 0.15, 0, 13, 'the punch bowl is at the bottom'],
];
const smooth = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;
// a bumpy value from 0 to 1 that is the same on every machine (no Math.random)
export const n2 = (x, s) => 0.5 + 0.25 * (Math.sin(x * 0.13 + s * 0.071) + Math.sin(x * 0.053 - s * 0.113 + 1.7));
const hotN = (x, s) => 0.5 + 0.25 * (Math.sin(x * 0.19 + s * 0.043 + 0.4) + Math.sin(x * 0.071 - s * 0.097 + 2.9)) + 0.12 * Math.sin(x * 0.6 + s * 0.5);

export function makeCourse(LEN = LEN0) {
  LEN = Math.max(300, LEN); const k = LEN / LEN0, K = v => v * k;
  const secs = SEC.map(([id, name, s0, slope, off, amp, tip], i) => ({ id, name, s0: K(s0), s1: i + 1 < SEC.length ? K(SEC[i + 1][2]) : LEN, slope, off, amp, tip, i }));
  const FIN = LEN - K(30), BOWL = FIN + 14, BOWL_R = 13;
  const road = { s0: K(468), s1: K(492) }; road.mid = (road.s0 + road.s1) / 2;
  const exitS = K(560);
  // cliffs: s, drop, half-width of the step in the creek (wide = rapids, narrow = a waterfall), half-width on the ridge
  const cliffs = [
    { s: K(232), d: 9, wg: 9, wr: 0.3, name: 'cliff' },
    { s: road.s1, d: 3.5, wg: 5, wr: 0.3, name: 'bank' },
    { s: exitS, d: 4, wg: 6, wr: 0.3, name: 'culvert' },
    { s: K(702), d: 12, wg: 9, wr: 0.3, name: 'cliff' },
    { s: K(936), d: 22, wg: 2.6, wr: 0.3, name: 'big' },
    { s: K(1262), d: 8, wg: 8, wr: 0.3, name: 'cliff' },
  ];
  const dams = [K(360), K(820), K(1350)].map(s => ({ s }));
  const kickers = []; for (let s = K(990); s < K(1235); s += Math.max(26, K(58))) kickers.push(s);
  const A = -80, N = Math.ceil(LEN + 160);
  const secAt = s => { for (let i = secs.length - 1; i >= 0; i--) if (s >= secs[i].s0) return secs[i]; return secs[0]; };
  // ----- the long profile and the creek's line, as tables at every unit, smoothed so nothing kinks -----
  const slope = new Float32Array(N), off = new Float32Array(N), amp = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const s = A + i, sc = secAt(s); let sl = sc.slope, o = sc.off, a = sc.amp;
    if (s < 8) sl = 0.0; if (s >= FIN - K(60)) sl = Math.min(sl, 0.07); if (s >= FIN + 2) sl = 0;
    if (s >= FIN - K(90)) { const t = smooth((s - (FIN - K(90))) / K(70)); o *= 1 - t; a *= 1 - t; }
    slope[i] = sl; off[i] = o; amp[i] = a;
  }
  // a centred moving average, twice (a soft blur); keep(s) pins the places that must stay exactly as they were
  const blur = (a, r, keep) => {
    let src = a; const n = a.length;
    for (let p = 0; p < 2; p++) {
      const pre = new Float64Array(n + 1); for (let i = 0; i < n; i++) pre[i + 1] = pre[i] + src[i];
      const b = new Float32Array(n); for (let i = 0; i < n; i++) { const lo = Math.max(0, i - r), hi = Math.min(n, i + r + 1); b[i] = (pre[hi] - pre[lo]) / (hi - lo); }
      src = b;
    }
    if (keep) for (let i = 0; i < n; i++) if (keep(A + i)) src[i] = a[i];
    return src;
  };
  const onRoad = s => s >= road.s0 && s <= road.s1;
  const sl2 = blur(slope, 8, onRoad), off2 = blur(off, 40), amp2 = blur(amp, 40);
  const Y = new Float32Array(N), C = new Float32Array(N); Y[0] = 0;
  for (let i = 1; i < N; i++) Y[i] = Y[i - 1] - sl2[i];
  const PER = 210;
  for (let i = 0; i < N; i++) { const s = A + i; C[i] = Math.max(-26, Math.min(26, off2[i] + amp2[i] * Math.sin(s * 2 * Math.PI / PER + 0.6))); }
  const tab = (T, s) => { const f = s - A, i = Math.max(0, Math.min(N - 2, Math.floor(f))), t = Math.max(0, Math.min(1, f - i)); return T[i] + (T[i + 1] - T[i]) * t; };
  const base = s => tab(Y, s), c = s => tab(C, s), dc = s => (tab(C, s + 1) - tab(C, s - 1)) / 2;
  const gf = s => smooth((s - 18) / 16) * (1 - smooth((s - FIN - 1) / 3)); // the creek fades in under the summit and runs into the bowl, past the finish line
  // two old bobsleigh runs down the snowfield, one along each side: a straight groove of ice (1 in the middle, 0 at its lip)
  const snow = secs[1], chute = (x, s) => { if (s < snow.s0 + 14 || s > snow.s1 - 6) return 0; const d = Math.abs(Math.abs(x) - CHUTE); return d >= 4 ? 0 : (1 - smooth(d / 4)) * smooth((s - snow.s0 - 14) / 16) * smooth((snow.s1 - 6 - s) / 12); };
  const step = u => u <= -1 ? 0 : u >= 1 ? 1 : smooth((u + 1) / 2);
  const bowlF = (x, s) => { const d = Math.hypot(x, s - BOWL); return 1 - smooth((d - BOWL_R - 4) / 14); }; // flat ground round the bowl

  function h(x, s) {
    const cc = c(s), d = Math.abs(x - cc), f = gf(s), gm = f * (1 - smooth((d - GW + 1) / 4));
    let y = base(s);
    for (const cl of cliffs) { if (s < cl.s - 12) break; y -= cl.d * step((s - cl.s) / lerp(cl.wr, cl.wg, gm)); }
    const flat = Math.max(bowlF(x, s), onRoad(s) ? 0.7 : 0);
    if (d < GW && f > 0) { y -= GD * (1 - Math.pow(d / GW, 2.6)) * f; }
    y += 0.06 * Math.min(d, 46) * f * (1 - bowlF(x, s));
    const cu = chute(x, s); if (cu > 0) y -= 1.5 * cu * cu;
    y += 0.75 * Math.sin(x * 0.23 + s * 0.11) * Math.sin(s * 0.057 - x * 0.09) * (1 - gm) * (1 - flat) * (1 - cu);
    const ax = Math.abs(x); if (ax > WALL) { const v = Math.pow(ax - WALL, 1.7) * 0.6; y += v * 26 / (26 + v); } // the valley's sides: steep at the foot, a shoulder about 24 up (sky and peaks over it)
    if (Math.abs(x - SKIX) < 6.5) for (const ks of kickers) { const u = s - ks; if (u > -6 && u < 0.35) { const w = 1 - smooth((Math.abs(x - SKIX) - 5) / 1.5); y += (u < 0 ? 1.8 * ((u + 6) / 6) ** 2 : 1.8 * (1 - u / 0.35)) * w; } }
    return y;
  }
  const inCreek = (x, s) => gf(s) > 0.5 && Math.abs(x - c(s)) < GW * 0.84 && s < FIN;
  const waterY = s => h(c(s), s) + GD * 0.62;
  const g = (x, s) => { const y = h(x, s); return inCreek(x, s) ? Math.max(y, waterY(s)) : y; };
  const hot = (x, s) => { const sc = secAt(s); return sc.id === 'hot' && hotN(x, s) > 0.6 && Math.abs(x - c(s)) > GW + 2.5 && Math.abs(x) < WALL - 2; };
  function surf(x, s) {
    if (inCreek(x, s)) return S.WATER;
    if (s > -6 && s < 8 && Math.abs(x) < 11) return S.WOOD;
    const sc = secAt(s), ax = Math.abs(x);
    if (ax > WALL - 4) return sc.id === 'village' ? S.GRASS : n2(x, s) > 0.5 ? S.ROCK : S.SNOW;
    switch (sc.id) {
      case 'summit': case 'snow': return chute(x, s) > 0.45 ? S.ICE : n2(x, s) > 0.78 ? S.ROCK : S.SNOW;
      case 'pines': case 'creek': return S.DIRT;
      case 'road': return S.ROAD;
      case 'hot': return hot(x, s) ? S.HOT : S.ROCK;
      case 'drop': return S.ROCK;
      case 'ski': return Math.abs(x - SKIX) < SKIW ? S.ICE : S.SNOW;
      default: return S.GRASS;
    }
  }
  return { LEN, k, FIN, BOWL, BOWL_R, secs, secAt, road, exitS, cliffs, dams, kickers, base, c, dc, gf, h, g, surf, hot, hotN, chute, inCreek, waterY };
}
