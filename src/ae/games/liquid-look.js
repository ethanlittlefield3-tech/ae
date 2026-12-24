// ---------- LIQUID: how the mountain and the racers look (liquid-course.js says where the ground is, liquid.js plays the race) ----------
// Everything here is built once, at the start. The ground is one grid whose columns bend with the creek, so the banks are
// clean curves; its shader draws the line between snow, rock, ice and hot rock for each pixel, not for each corner of the grid.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SKIN } from '../chars.js';
import { skyDome } from '../dress.js';
import { S, GW, WALL, SKIX, SKIW, STREET, n2 } from './liquid-course.js';

const PI = Math.PI, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), sm = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const SKY = 0xb9dcf5; // the haze at the horizon, and the fog

// ----- one small picture of noise that every surface reads: r and g two soft noises, b the distance to a crack (all of it tiles) -----
function noiseTex(keep) {
  const N = 256, d = new Uint8Array(N * N * 4); let s = 77; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const lat = [...Array(12)].map(() => Float32Array.from({ length: 64 * 64 }, rnd));
  const vn = (L, f, x, y) => { const X = x * f / N, Y = y * f / N, i = Math.floor(X), j = Math.floor(Y), u = X - i, v = Y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), at = (p, q) => L[(q % f) * 64 + (p % f)]; return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b; };
  const C = 9, cell = [...Array(C * C)].map(() => [rnd(), rnd()]);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let r = 0, g = 0, w = 0.5; for (let o = 0; o < 5; o++, w *= 0.5) { r += w * vn(lat[o], 4 << Math.min(o, 4), x, y); g += w * vn(lat[o + 5], 6 << Math.min(o, 3), x, y); }
    const cx = x / N * C, cy = y / N * C, ix = Math.floor(cx), iy = Math.floor(cy); let d1 = 9, d2 = 9;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const q = cell[((iy + j + C) % C) * C + (ix + i + C) % C], e = Math.hypot(ix + i + q[0] - cx, iy + j + q[1] - cy); if (e < d1) { d2 = d1; d1 = e; } else if (e < d2) d2 = e; }
    const k = (y * N + x) * 4; d[k] = clamp((r / 0.97 - 0.5) * 1.7 + 0.5, 0, 1) * 255; d[k + 1] = clamp((g / 0.97 - 0.5) * 1.7 + 0.5, 0, 1) * 255; d[k + 2] = clamp(d2 - d1, 0, 1) * 255; d[k + 3] = 255;
  }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return keep(t);
}

export function makeLook({ keep, scene, CO, L, rnd }) {
  const { LEN, FIN, c, h, surf } = CO, tex = noiseTex(keep), uT = { value: 0 }, uN = { value: tex };

  // ================= the ground =================
  const gMat = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 }));
  gMat.onBeforeCompile = sh => {
    sh.uniforms.uT = uT; sh.uniforms.uN = uN;
    sh.vertexShader = 'attribute vec4 aS; varying vec4 vS; varying vec3 vW; varying float vUp;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vS = aS; vW = position; vUp = normal.y;');
    sh.fragmentShader = 'uniform float uT; uniform sampler2D uN; varying vec4 vS; varying vec3 vW; varying float vUp; float lqSnow; float lqHot; float lqIce; vec3 lqA; vec3 lqB;\n' + sh.fragmentShader
      .replace('#include <color_fragment>', `
        lqA = texture2D(uN, vW.xz * 0.035).rgb; lqB = texture2D(uN, vW.xz * 0.16 + 0.37).rgb;
        float steep = 1.0 - smoothstep(0.62, 0.80, vUp + (lqB.r - 0.5) * 0.14);
        vec3 base = vColor.rgb * (0.72 + 0.56 * lqB.g) * (0.86 + 0.28 * lqA.r);
        // bare rock on anything steep, in bands
        float band = texture2D(uN, vec2((vW.x + vW.z) * 0.02, vW.y * 0.22)).r;
        vec3 rock = mix(vec3(0.115, 0.125, 0.155), vec3(0.36, 0.34, 0.335), band) * (0.75 + 0.5 * lqB.g);
        rock *= 0.86 + 0.14 * smoothstep(0.02, 0.16, texture2D(uN, vec2((vW.x + vW.z) * 0.07, vW.y * 0.05)).b);
        base = mix(base, rock, steep);
        lqSnow = smoothstep(0.44, 0.56, vS.w + (lqA.g - 0.5) * 0.55 + (lqB.r - 0.5) * 0.22) * (1.0 - steep * 0.93);
        vec3 snow = mix(vec3(0.60, 0.76, 0.98), vec3(0.98, 0.985, 1.0), smoothstep(0.28, 0.62, lqA.r * 0.6 + lqB.r * 0.4));
        base = mix(base, snow, lqSnow);
        // blue ice: the piste and the chutes, with scratches along the fall line
        lqIce = smoothstep(0.0, 0.5, vS.y + (lqB.r - 0.5) * 0.7);
        float scr = texture2D(uN, vec2(vW.x * 0.55, vW.z * 0.025)).g;
        base = mix(base, mix(vec3(0.20, 0.55, 0.86), vec3(0.72, 0.93, 1.0), smoothstep(0.42, 0.95, scr)), lqIce * 0.96);
        lqSnow *= 1.0 - lqIce;
        // hot rock: black crust, with the glow in its cracks (added below, as light)
        lqHot = smoothstep(0.0, 0.05, vS.x + (lqB.r - 0.5) * 0.06);
        base = mix(base, vec3(0.05, 0.035, 0.034) * (0.6 + lqB.g), lqHot);
        // the bed and the wet edge of the creek
        float bed = 1.0 - smoothstep(-0.9, 0.35, vS.z + (lqB.r - 0.5) * 0.9);
        base = mix(base, vec3(0.13, 0.17, 0.17) * (0.6 + 0.8 * lqB.g), bed * 0.85); lqSnow *= 1.0 - bed;
        diffuseColor.rgb = base;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.16, lqIce);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec2 u = vW.xz * vec2(0.09, 0.05); float e = 0.012, k0 = texture2D(uN, u).r, kx = texture2D(uN, u + vec2(e, 0.0)).r, kz = texture2D(uN, u + vec2(0.0, e)).r;
          vec3 bump = vec3((k0 - kx), 0.0, (k0 - kz)) * (0.6 + 1.5 * lqSnow) * (1.0 - 0.7 * lqIce); normal = normalize(normal + mat3(viewMatrix) * bump); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { float ck = texture2D(uN, vW.xz * 0.05 + (lqB.rg - 0.5) * 0.035).b, pulse = 0.75 + 0.25 * sin(uT * 1.7 + lqA.r * 14.0), edge = 1.0 - smoothstep(0.0, 0.09, abs(vS.x));
          float glow = (1.0 - smoothstep(0.02, 0.17, ck)) + 0.25 * (1.0 - smoothstep(0.1, 0.5, ck));
          totalEmissiveRadiance += lqHot * glow * pulse * mix(vec3(1.9, 0.30, 0.03), vec3(2.6, 1.25, 0.25), 1.0 - smoothstep(0.0, 0.05, ck)) + vec3(0.8, 0.14, 0.02) * edge * step(-0.09, vS.x) * 0.5 * step(-5.0, vS.x); }`);
  };
  gMat.customProgramCacheKey = () => 'lq-ground';
  {
    // the grid: columns by how far they are from the creek (u), rows every 2 units and either side of each cliff's edge
    const U = []; for (let u = 0; u < 9.01; u += u < 4 ? 1.35 : 0.9) U.push(u); for (let u = 10.6; u < 44; u += 2) U.push(u); for (const u of [46, 50, 55, 61, 68, 76]) U.push(u);
    const COLS = [...U.slice(1).reverse().map(u => -u), ...U], W = COLS.length;
    const extra = CO.cliffs.flatMap(cl => [cl.s - 0.32, cl.s + 0.32]).concat([...CO.kickers, ...CO.ramps].flatMap(k => [k - 0.05, k + 0.4]), [CO.road.s0, CO.road.s1 - 0.4]);
    const rows = []; for (let s = -60; s <= LEN + 60; s += 2) rows.push(s); for (const e of extra) rows.push(e); rows.sort((a, b) => a - b);
    const RN = rows.length, pos = new Float32Array(RN * W * 3), nor = new Float32Array(RN * W * 3), col = new Float32Array(RN * W * 3), aS = new Float32Array(RN * W * 4), C1 = new THREE.Color(), C2 = new THREE.Color();
    const SCOL = [0x7c828c, 0x7c828c, 0x6d6660, 0x4a3f3a, 0x4a4a26, 0x34363b, 0x5c9e34, 0x4a4a3a, 0x8a5e3a]; // under the snow
    rows.forEach((s, r) => {
      const cc = c(s), sc = CO.secAt(s), id = sc.id, tS = s - sc.s0;
      COLS.forEach((u, i) => {
        const x = u + cc * (1 - (u / 76) * (u / 76)), y = h(x, s), k = r * W + i, ax = Math.abs(x), sf = surf(x, s);
        pos[k * 3] = x; pos[k * 3 + 1] = y; pos[k * 3 + 2] = -s;
        C1.setHex(sf === S.ROCK && (id === 'summit' || id === 'snow') ? 0x828a99 : SCOL[sf]); if (sf === S.WATER) C1.setHex(id === 'village' ? 0x5c9e34 : 0x5a5348);
        if (id === 'pines' || id === 'creek') C1.lerp(C2.setHex(0x5a7a2c), sm(0.35, 0.75, n2(x * 1.7, s * 1.3)) * 0.8);
        if (id === 'village') C1.lerp(C2.setHex(0x9bb83c), sm(0.4, 0.8, n2(x * 1.3 + 40, s)) * 0.6);
        if (ax > WALL + 1 && id !== 'village') C1.setHex(0x5f5a56);
        // how much snow lies here: everywhere at the top and on the ski run, patches in the woods, none on the road or the hot rocks
        let sn = id === 'summit' || id === 'snow' ? (sf === S.ROCK && ax < WALL - 4 ? 0.12 : 1) : id === 'ski' ? 1 : id === 'pines' ? 0.62 - 0.55 * sm(0, 90, tS) + 0.35 * (n2(x * 2.2, s * 1.9) - 0.5) : id === 'drop' ? 0.75 : id === 'hot' ? 0.05 : id === 'creek' ? 0.1 : 0;
        if (id === 'village') sn = 0.7 - 0.9 * sm(0, 70, tS);
        if (ax > WALL - 2) { const top = y - h(0, s); sn = Math.max(sn * 0.8, id === 'village' ? 0.4 : 0.95 * sm(4, 14, top)); }
        aS[k * 4] = id === 'hot' && ax < WALL - 1 ? Math.min(CO.hotN(x, s) - 0.6, (Math.abs(x - cc) - GW - 2.5) * 0.1) : -9;
        aS[k * 4 + 1] = Math.max((CO.chute(x, s) - 0.35) * 5, id === 'ski' ? Math.max(SKIW - Math.abs(x - SKIX), CO.apron(x, s) ? 2 : -9) : -9);
        aS[k * 4 + 2] = CO.base && s > 18 && s < FIN + 2 ? (Math.abs(x - cc) - GW) * 1 : 9; aS[k * 4 + 3] = sn;
        if ((id === 'ski' && Math.abs(x - SKIX) < 5.6 && CO.kickers.some(q => s > q - 6 && s < q + 0.4)) || (id === 'village' && Math.abs(x - STREET) < 4 && CO.ramps.some(q => s > q - 6 && s < q + 0.4))) { C1.setHex(0xff7a22); aS[k * 4 + 1] = -9; aS[k * 4 + 3] = -1; }
        col[k * 3] = C1.r; col[k * 3 + 1] = C1.g; col[k * 3 + 2] = C1.b;
      });
    });
    for (let r = 0; r < RN; r++) for (let i = 0; i < W; i++) {
      const k = r * W + i, l = r * W + Math.max(0, i - 1), q = r * W + Math.min(W - 1, i + 1), a = Math.max(0, r - 1) * W + i, b = Math.min(RN - 1, r + 1) * W + i;
      const ux = pos[q * 3] - pos[l * 3], uy = pos[q * 3 + 1] - pos[l * 3 + 1], uz = pos[q * 3 + 2] - pos[l * 3 + 2], vx = pos[b * 3] - pos[a * 3], vy = pos[b * 3 + 1] - pos[a * 3 + 1], vz = pos[b * 3 + 2] - pos[a * 3 + 2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const ln = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; } nor[k * 3] = nx / ln; nor[k * 3 + 1] = ny / ln; nor[k * 3 + 2] = nz / ln;
    }
    // cut into pieces of about 100 units, so the ones out of view are not drawn
    const PER = 52; for (let r0 = 0; r0 < RN - 1; r0 += PER) {
      const r1 = Math.min(RN - 1, r0 + PER), nr = r1 - r0 + 1, idx = [], cut = (A, w) => new THREE.BufferAttribute(A.slice(r0 * W * w, (r1 + 1) * W * w), w);
      for (let r = 0; r < nr - 1; r++) for (let i = 0; i < W - 1; i++) { const a = r * W + i, b = a + 1, d = a + W, e = d + 1; if ((r + i) & 1) idx.push(a, b, d, b, e, d); else idx.push(a, b, e, a, e, d); }
      const g = keep(new THREE.BufferGeometry()); g.setAttribute('position', cut(pos, 3)); g.setAttribute('normal', cut(nor, 3)); g.setAttribute('color', cut(col, 3)); g.setAttribute('aS', cut(aS, 4)); g.setIndex(idx); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, gMat); m.receiveShadow = true; scene.add(m);
    }
  }

  // ================= the creek: water that runs, white where it breaks (the banks, the rapids, the falls) =================
  const wMat = keep(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.14, transparent: true, opacity: 0.93, side: THREE.DoubleSide }));
  wMat.onBeforeCompile = sh => {
    sh.uniforms.uT = uT; sh.uniforms.uN = uN;
    sh.vertexShader = 'attribute vec3 aF; varying vec3 vF;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vF = aF;');
    sh.fragmentShader = 'uniform float uT; uniform sampler2D uN; varying vec3 vF; float lqFoam; float lqN;\n' + sh.fragmentShader
      .replace('#include <color_fragment>', `
        float run = uT * 0.16; vec3 a = texture2D(uN, vec2(vF.x * 0.34, vF.y * 0.022 - run)).rgb, b = texture2D(uN, vec2(vF.x * 0.62 + 0.4, vF.y * 0.055 - run * 1.9)).rgb;
        lqN = a.r * 0.55 + b.g * 0.45; float edge = abs(vF.x);
        lqFoam = smoothstep(0.80, 0.97, edge + (b.r - 0.5) * 0.35) * 0.85 + smoothstep(0.62, 0.72, lqN) * 0.55 + vF.z * smoothstep(0.30, 0.62, lqN + vF.z * 0.22);
        lqFoam = clamp(lqFoam, 0.0, 1.0);
        diffuseColor.rgb = mix(mix(vec3(0.015, 0.20, 0.42), vec3(0.06, 0.50, 0.72), smoothstep(0.25, 0.95, edge * 0.7 + lqN * 0.5)), vec3(0.93, 0.98, 1.0), lqFoam);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(0.12, 0.7, lqFoam);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = normalize(normal + mat3(viewMatrix) * vec3(a.g - 0.5, 0.0, b.r - 0.5) * 0.55);');
  };
  wMat.customProgramCacheKey = () => 'lq-water';
  for (let s0 = 23; s0 < FIN; s0 += 100) {
    const pos = [], fl = [], idx = [], XS = [-1, -0.5, 0, 0.5, 1]; let r = 0;
    for (let s = s0; s <= Math.min(FIN, s0 + 101); s += 1, r++) { const cc = c(s), wy = CO.waterY(s) + 0.04, fall = clamp((CO.waterY(s - 1) - CO.waterY(s + 1) - 0.85) / 1.6, 0, 1), w = GW * 0.9 * clamp((s - 15) / 16, 0.4, 1); for (const k of XS) { pos.push(cc + k * w, wy, -s); fl.push(k, s, fall); } }
    for (let i = 0; i < r - 1; i++) for (let j = 0; j < 4; j++) { const a = i * 5 + j, b = a + 1, d = a + 5, e = d + 1; idx.push(a, b, d, b, e, d); }
    const g = keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aF', new THREE.Float32BufferAttribute(fl, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, wMat); m.receiveShadow = true; scene.add(m);
  }

  // ================= the sky and the far range: they travel with the camera =================
  const far = new THREE.Group(); scene.add(far);
  const dome = skyDome(keep, [[-1, SKY], [-0.02, SKY], [0.1, 0x9bcdf5], [0.35, 0x4f9fe8], [1, 0x1f5fb8]], { r: 60, glow: { dir: [-0.9, -0.5], color: 0xfff1cf, spread: 5, height: 5, amount: 0.75 } }); dome.material.toneMapped = false; far.add(dome); // (the fog is laid over the picture after the tone curve: the sky and the range must skip the curve too, or the two never meet)
  {
    // three ranges, the farther the paler. Each is a ring of real slopes: a jagged ridge, spurs running down from it, every face
    // lit by the sun once, here. Their feet go down past the horizon and melt into the haze (the course looks down a mountain).
    const pos = [], col = [], hz = new THREE.Color(SKY), A = new THREE.Color(), B = new THREE.Color(), SUN = new THREE.Vector3(-0.62, 0.5, 0.6).normalize(), PURE = new THREE.Color(0xffffff), N1 = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
    const wob = (v, k) => { const f = Math.sin(v * 127.1 + k * 311.7) * 43758.5453; return f - Math.floor(f); };
    [[57, 0.19, -0.02, 0.62, 76], [53, 0.125, -0.07, 0.42, 96], [49, 0.06, -0.17, 0.2, 116]].forEach(([r, top, foot, haze, W], li) => {
      const H = 6, line = [], at = (i, j) => {
        i = (i + W) % W; const v = j / H, spur = i % 2 ? 0.86 : 1, y0 = r * foot, y1 = r * (foot * 0.2 + (top - foot * 0.2) * line[i]), a = (i + (j && j < H ? (wob(i + j * 17, li) - 0.5) * 0.7 : 0)) / W * PI * 2 + li, rr = r - (1 - v) * 7 - (1 - spur) * 9 * v * (1 - v) * 4;
        return new THREE.Vector3(Math.sin(a) * rr, y0 + (y1 - y0) * Math.pow(v, 1.25) + (j && j < H ? (wob(i * 3 + j, li + 5) - 0.5) * r * 0.012 : 0), Math.cos(a) * rr); };
      for (let i = 0; i < W; i++) { const u = i / W * PI * 2; line.push(0.2 + 0.5 * Math.pow(1 - Math.abs(Math.sin(u * 4.5 + li * 2)), 1.4) + 0.3 * (1 - Math.abs(Math.sin(u * 11 + li))) + (i % 2 ? 0 : 0.24 * wob(i, li + 9))); }
      const face = (p, q, s) => {
        N1.crossVectors(e1.subVectors(q, p), e2.subVectors(s, p)).normalize(); if (N1.x * p.x + N1.z * p.z > 0) N1.negate();
        const y = (p.y + q.y + s.y) / 3, lit = clamp(N1.dot(SUN) * 0.75 + 0.42, 0, 1), snow = sm(0.0, 0.03, y / r - (li === 2 ? -0.075 : -0.02) + (wob(p.x * 3.1, p.z) - 0.5) * 0.035);
        A.setHex(0x2f4674).lerp(B.setHex(0x93a0ba), lit); A.lerp(B.setHex(0x7aa6e4).lerp(PURE, lit), snow * 0.95);
        for (const w of [p, q, s]) { const k = haze + (1 - haze) * (1 - sm(foot, foot * 0.25 + top * 0.28, w.y / r)); B.copy(A).lerp(hz, k); pos.push(w.x, w.y, w.z); col.push(B.r, B.g, B.b); }
      };
      for (let i = 0; i < W; i++) for (let j = 0; j < H; j++) { const p = at(i, j), q = at(i + 1, j), s = at(i, j + 1), u = at(i + 1, j + 1); if ((i + j) & 1) { face(p, q, s); face(q, u, s); } else { face(p, q, u); face(p, u, s); } }
    });
    const g = keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const m = new THREE.Mesh(g, keep(new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, toneMapped: false, depthWrite: false, side: THREE.DoubleSide }))); m.renderOrder = -1; m.frustumCulled = false; far.add(m);
  }

  // ================= trees, rocks and the rest: what stands between the camera and the last racer fades away =================
  const uF = { value: new THREE.Vector2(0, 1) };
  const things = keep(SKIN.clone()); things.roughness = 0.8;
  things.onBeforeCompile = sh => {
    sh.uniforms.uF = uF; sh.fragmentShader = 'uniform vec2 uF;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      { float side = smoothstep(0.55, 0.9, abs(vViewPosition.x) / max(0.1, vViewPosition.z * uF.y)), keepA = max(side * step(4.0, vViewPosition.z), smoothstep(uF.x - 4.0, uF.x, vViewPosition.z));
        float d = 0.02 + 0.98 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); if (keepA < d) discard; }`);
  };
  things.customProgramCacheKey = () => 'lq-things';
  // a pine: ragged tiers of boughs, each with its own snow, darker toward the trunk (the colour is in the corners)
  function pine(snowy, tiers = 4) {
    const gs = [], paint = (g, f) => { const q = g.index ? g.toNonIndexed() : g; g !== q && g.dispose(); q.computeVertexNormals(); q.deleteAttribute('uv'); const p = q.attributes.position, a = new Float32Array(p.count * 3), C = new THREE.Color(); for (let i = 0; i < p.count; i++) { if (i % 3 === 0) f(C, (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3); a[i * 3] = C.r; a[i * 3 + 1] = C.g; a[i * 3 + 2] = C.b; } q.setAttribute('color', new THREE.BufferAttribute(a, 3)); gs.push(q); };
    paint(new THREE.CylinderGeometry(0.15, 0.24, 1.3, 5).translate(0, 0.6, 0), C => C.setHex(0x4a3322));
    for (let t = 0; t < tiers; t++) {
      const k = t / (tiers - 1), y0 = 0.75 + t * (3.3 / tiers) * 1.05, R = 1.45 * (1 - k * 0.66), H = 1.75 - k * 0.35, n = 8;
      const g = new THREE.ConeGeometry(R, H, n, 2, true).translate(0, y0 + H / 2, 0), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), low = p.getY(i) < y0 + 0.1, w = 1 + (low ? 0.2 * Math.cos(a * 4 + t * 1.9) : 0); p.setXYZ(i, p.getX(i) * w, p.getY(i) + (low ? 0.16 * Math.cos(a * 4 + t * 1.9) : 0), p.getZ(i) * w); }
      let fi = 0; paint(g, (C, x, y) => { const u = (y - y0) / H, w = (fi++ * 7) % 5; if (snowy && u > (w ? 0.2 : 0.4)) C.setHex(w === 2 ? 0xe2eeff : 0xffffff); else C.setHex(u < 0.3 ? (w > 2 ? 0x2f6e3d : 0x25592f) : 0x1f4d2f); });
    }
    const g = keep(mergeGeometries(gs)); gs.forEach(q => q.dispose()); return g;
  }
  function boulder(sd, snowy) {
    const g0 = new THREE.IcosahedronGeometry(1, 1), p = g0.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + 0.2 * Math.sin(x * 3.1 + sd) * Math.sin(z * 2.7 + sd * 2) + 0.12 * Math.sin(y * 4 + sd * 3); p.setXYZ(i, x * k * 1.2, y * k * 0.85 + 0.35, z * k); }
    g0.deleteAttribute('uv'); g0.computeVertexNormals(); const nn = g0.attributes.normal, a = new Float32Array(p.count * 3), C = new THREE.Color(); for (let i = 0; i < p.count; i++) { if (snowy && nn.getY(i) > 0.62) C.setHex(0xeef5ff); else C.setHex(0x7a746e).multiplyScalar(0.8 + 0.35 * Math.abs(Math.sin(i / 3 | 0))); a[i * 3] = C.r; a[i * 3 + 1] = C.g; a[i * 3 + 2] = C.b; } g0.setAttribute('color', new THREE.BufferAttribute(a, 3)); return keep(g0);
  }

  return { uT, uF, tex, far, things, pine, boulder };
}

// ================= a racer's own skin: a wobble, a bright rim, light that shines through the thin parts =================
export function liquidMat(color) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.08, metalness: 0, emissive: color, emissiveIntensity: 0.22 });
  m.userData.t = { value: 0 }; m.userData.k = { value: 0.08 }; m.userData.l = { value: new THREE.Vector3() };
  m.onBeforeCompile = sh => {
    sh.uniforms.uT = m.userData.t; sh.uniforms.uK = m.userData.k; sh.uniforms.uL = m.userData.l;
    // uL leans the top of the blob (the stick shows in the body the same frame); the bottom spreads where it lies
    sh.vertexShader = 'uniform float uT; uniform float uK; uniform vec3 uL;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float lqw = sin(position.x * 4.0 + uT * 7.0) * sin(position.y * 5.0 + uT * 5.3) + sin(position.z * 4.5 - uT * 6.1) * 0.6; transformed += normal * lqw * uK;
      float lqh = position.y * 0.5 + 0.5; transformed.xz *= 1.0 + 0.22 * (1.0 - lqh) * (1.0 - lqh); transformed += uL * lqh * lqh;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `{ float rim = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 2.6); outgoingLight += mix(diffuse, vec3(1.0), 0.55) * rim * 0.75; float hi = pow(clamp(dot(normalize(vViewPosition + vec3(-1.4, 3.2, 0.0) * length(vViewPosition) * 0.35), normal), 0.0, 1.0), 60.0); outgoingLight += vec3(1.0) * hi * 0.85; }\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'lq-blob2'; return m;
}
export function iceMat(color) {
  const m = new THREE.MeshStandardMaterial({ color: color.clone().lerp(new THREE.Color(0xdff6ff), 0.02), roughness: 0.06, transparent: true, opacity: 0.95, flatShading: true, emissive: color, emissiveIntensity: 0.34 });
  m.onBeforeCompile = sh => { sh.vertexShader = 'varying vec3 vIce;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vIce = position;'); sh.fragmentShader = 'varying vec3 vIce;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', `{ float rim = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 1.6); outgoingLight += vec3(0.75, 0.93, 1.0) * rim * 0.28; vec3 q = normalize(vViewPosition + vec3(-1.4, 3.0, 0.0) * length(vViewPosition) * 0.35); outgoingLight += vec3(1.0) * pow(clamp(dot(q, normal), 0.0, 1.0), 24.0) * 0.6; float ed = max(max(min(abs(vIce.x), abs(vIce.y)), min(abs(vIce.y), abs(vIce.z))), min(abs(vIce.x), abs(vIce.z))); outgoingLight = mix(outgoingLight, vec3(0.92, 0.98, 1.0), smoothstep(0.62, 0.70, ed) * 0.85); }\n#include <opaque_fragment>`); };
  m.customProgramCacheKey = () => 'lq-ice'; return m;
}

// ================= the trail: a wet stripe of each racer's colour on the ground behind them (one mesh for everyone) =================
export function makeTrails({ keep, scene, colors, g }) {
  const n = colors.length, N = 34, STEP = 0.9, V = n * N * 2, pos = new Float32Array(V * 3), col = new Float32Array(V * 4), idx = [];
  // each point keeps its two edges (x, height, s) from the moment it was laid down: the ground does not move, so neither do they
  const E = new Float32Array(n * N * 6), px = new Float32Array(n * N), ps = new Float32Array(n * N), pa = new Float32Array(n * N), head = new Int16Array(n), rgb = colors.map(c => c.clone().lerp(new THREE.Color(0xffffff), 0.12));
  for (let i = 0; i < n; i++) for (let k = 0; k < N - 1; k++) { const a = (i * N + k) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const geo = keep(new THREE.BufferGeometry()), P = new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage), C = new THREE.BufferAttribute(col, 4).setUsage(THREE.DynamicDrawUsage); geo.setAttribute('position', P); geo.setAttribute('color', C); geo.setIndex(idx);
  const m = new THREE.Mesh(geo, keep(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: THREE.DoubleSide }))); m.frustumCulled = false; m.renderOrder = 1; scene.add(m);
  const lay = (k, x, s, tx, ts, w) => { const e = k * 6, lx = x + ts * w, ls = s - tx * w, rx = x - ts * w, rs = s + tx * w; E[e] = lx; E[e + 1] = g(lx, ls) + 0.08; E[e + 2] = ls; E[e + 3] = rx; E[e + 4] = g(rx, rs) + 0.08; E[e + 5] = rs; };
  return {
    // where racer i is now: w half the stripe's width, a how strong (0: in the air or gone, the stripe has a gap there)
    add(i, x, s, w, a) {
      const o = i * N, k0 = o + head[i], dx = x - px[k0], ds = s - ps[k0], d = Math.sqrt(dx * dx + ds * ds);
      if (d > 12) { for (let q = 0; q < N; q++) pa[o + q] = 0; px[k0] = x; ps[k0] = s; lay(k0, x, s, 0, 1, w); return; }
      if (d < 0.05) return; // the newest point rides under the racer; past a step it is left there and the next one starts
      const kp = o + (head[i] + N - 1) % N, qx = x - px[kp], qs = s - ps[kp], q = Math.sqrt(qx * qx + qs * qs);
      let k = k0; if (q > STEP) { head[i] = (head[i] + 1) % N; k = o + head[i]; }
      px[k] = x; ps[k] = s; pa[k] = a; lay(k, x, s, dx / d, ds / d, w);
    },
    draw() {
      for (let i = 0; i < n; i++) for (let j = 0; j < N; j++) {
        const k = i * N + (head[i] - j + N) % N, e = k * 6, o = (i * N + j) * 2, t = j / N, f = t * 0.38, r = 1 - f, u = o * 3;
        pos[u] = E[e] * r + E[e + 3] * f; pos[u + 1] = E[e + 1] * r + E[e + 4] * f; pos[u + 2] = -(E[e + 2] * r + E[e + 5] * f); pos[u + 3] = E[e + 3] * r + E[e] * f; pos[u + 4] = E[e + 4] * r + E[e + 1] * f; pos[u + 5] = -(E[e + 5] * r + E[e + 2] * f);
        const a = pa[k] * Math.min(1, (1 - t) * 1.6), cc = rgb[i]; for (let q = 0; q < 2; q++) { const c = (o + q) * 4; col[c] = cc.r; col[c + 1] = cc.g; col[c + 2] = cc.b; col[c + 3] = a; }
      }
      P.needsUpdate = C.needsUpdate = true;
    },
    show(v) { m.visible = v; },
  };
}
