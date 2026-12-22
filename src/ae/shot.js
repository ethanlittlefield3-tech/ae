// ---------- the camera of a game seen from above: as close as it can stand with everybody who matters in the picture ----------
//   const shot = framer(camera, { pitch: 0.9, side: 0.84, top: 0.76, bottom: 0.84 });   // (how much of each half of the frame may be used)
//   shot.clear(); shot.add(x, y, z) for each head and foot; shot.aim(dt, { near: 13, far: 30, cx: 5, cz0: -3, cz1: 3, shake });
// It looks down at `pitch` radians. It backs away fast, comes in slowly and glides sideways, so it never jumps and nobody is cut off.
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export function framer(camera, { pitch = 0.95, side = 0.88, top = 0.84, bottom = 0.84, out = 5, into = 1.5, pan = 3.2, max = 32 } = {}) {
  const cs = Math.cos(pitch), sn = Math.sin(pitch), pts = new Float32Array(max * 3), cam = { x: 0, z: 0, d: 0 }; let n = 0;
  const S = {
    cam, get count() { return n / 3; },
    clear() { n = 0; },
    add(x, y, z) { if (n < pts.length) { pts[n++] = x; pts[n++] = y; pts[n++] = z; } },
    away(fx, fz) { // how far back it must stand to hold the points while it looks at (fx, fz) on the ground
      const tv = Math.tan(camera.fov * Math.PI / 360), mx = tv * camera.aspect * side, mt = tv * top, mb = tv * bottom; let d = 0;
      for (let i = 0; i < n; i += 3) { const y = pts[i + 1], z = pts[i + 2] - fz, u = y * cs - z * sn, f = y * sn + z * cs, a = Math.abs(pts[i] - fx) / mx + f, b = (u > 0 ? u / mt : -u / mb) + f; if (a > d) d = a; if (b > d) d = b; } // (f: how much nearer than the middle of the picture a point is)
      return d;
    },
    aim(dt, { near = 12, far = 60, cx = 99, cz0 = -99, cz1 = 99, shake = 0, fx = null, fz = null } = {}) { // dt 0: at once
      if (fx === null) {
        let x0 = 1e9, x1 = -1e9, u0 = 1e9, u1 = -1e9; for (let i = 0; i < n; i += 3) { const x = pts[i], u = pts[i + 1] * cs - pts[i + 2] * sn; if (x < x0) x0 = x; if (x > x1) x1 = x; if (u < u0) u0 = u; if (u > u1) u1 = u; }
        if (!n) { fx = cam.x; fz = cam.z; } else { fx = clamp((x0 + x1) / 2, -cx, cx); fz = clamp(-(u0 + u1) / 2 / sn, cz0, cz1); }
      }
      const d = clamp(S.away(fx, fz), near, far), e = !dt || !cam.d ? 1 : Math.min(1, dt * (d > cam.d ? out : into)), g = !dt || !cam.d ? 1 : Math.min(1, dt * pan);
      cam.d += (d - cam.d) * e; cam.x += (fx - cam.x) * g; cam.z += (fz - cam.z) * g;
      const k = shake * shake * 0.5, jx = (Math.random() - 0.5) * k, jz = (Math.random() - 0.5) * k;
      camera.position.set(cam.x + jx, cam.d * sn, cam.z + cam.d * cs + jz); camera.lookAt(cam.x + jx, 0, cam.z + jz);
    },
  };
  return S;
}
