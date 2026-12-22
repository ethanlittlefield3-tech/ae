// soft smoke: any number of puffs in one draw call. A puff is a ball that fades toward its own edge, so it reads as
// smoke or cloud and not as a glass bead. Each has its place, size, colour and how thick it is (a: 0 is gone).
// shade: a color for the side away from the sun (a direction in the world), which turns smoke into a sunlit cloud.
//   const P = softPuffs(30, keep); scene.add(P.mesh); P.set(i, x, y, z, size, color, a); ... P.flush() once a frame
import * as THREE from 'three';
export function softPuffs(n, keep = x => x, { detail = 10, soft = 1.5, fog = true, shade = null, sun = [-0.55, 0.6, 0.58] } = {}) {
  const geo = keep(new THREE.SphereGeometry(1, detail, Math.round(detail * 0.7))), al = new THREE.InstancedBufferAttribute(new Float32Array(n), 1); al.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aA', al);
  const mat = keep(new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, fog }));
  const sh = shade == null ? null : { uSh: { value: new THREE.Color(shade) }, uSun: { value: new THREE.Vector3(...sun).normalize() } };
  mat.onBeforeCompile = s => {
    if (sh) Object.assign(s.uniforms, sh);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aA; varying float vA; varying vec3 vNo, vVi, vNw;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvA = aA; vVi = -mvPosition.xyz; vNo = normalize(normalMatrix * (mat3(instanceMatrix) * normal)); vNw = normalize(mat3(modelMatrix) * (mat3(instanceMatrix) * normal));');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vA; varying vec3 vNo, vVi, vNw;' + (sh ? '\nuniform vec3 uSh, uSun;' : ''))
      .replace('#include <color_fragment>', `#include <color_fragment>\nfloat fc = max(dot(normalize(vNo), normalize(vVi)), 0.0); diffuseColor.a *= vA * pow(fc, ${soft.toFixed(2)});` + (sh ? '\ndiffuseColor.rgb *= mix(uSh, vec3(1.0), smoothstep(-0.35, 0.95, dot(normalize(vNw), uSun)));' : ''));
  };
  mat.customProgramCacheKey = () => 'ae-puff-' + soft + (sh ? '-lit' : '');
  const mesh = new THREE.InstancedMesh(geo, mat, n), M = new THREE.Matrix4(), C = new THREE.Color(); mesh.frustumCulled = false; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  M.makeScale(0, 0, 0); for (let i = 0; i < n; i++) { mesh.setMatrixAt(i, M); mesh.setColorAt(i, C.set(0xffffff)); }
  let dirty = false;
  return {
    mesh,
    set(i, x, y, z, s, color, a, flat = 1) { M.makeScale(a > 0 ? s : 0, a > 0 ? s * flat : 0, a > 0 ? s : 0); M.setPosition(x, y, z); mesh.setMatrixAt(i, M); if (color !== undefined && color !== null) { mesh.setColorAt(i, C.set(color)); mesh.instanceColor.needsUpdate = true; } al.array[i] = a; dirty = true; },
    flush() { if (dirty) { dirty = false; mesh.instanceMatrix.needsUpdate = true; al.needsUpdate = true; } },
  };
}
