// ---------- asset viewer: browse the studio library, spin a model, play its animations, copy the line of code ----------
// Built to dist/viewer.html. Works with mouse (drag to turn, wheel to zoom), touch (drag, pinch) and a controller (sticks).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { catalog, lib, animator, fitHeight } from './kit/assets.js';
import { createRenderer } from './kit/quality.js';

const $ = id => document.getElementById(id);
const r = createRenderer($('cv')); r.setPixelRatio(Math.min(devicePixelRatio, 2));
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0e1512);
const cam = new THREE.PerspectiveCamera(40, 1, 0.01, 200); cam.position.set(2.5, 1.8, 3.2);
scene.add(new THREE.HemisphereLight(0xdfefff, 0x2a2018, 1.6));
const sun = new THREE.DirectionalLight(0xffe2c4, 2.2); sun.position.set(3, 5, 2); scene.add(sun);
const grid = new THREE.GridHelper(10, 20, 0xff6a2b, 0x2a3a32); scene.add(grid);
const orbit = new OrbitControls(cam, $('cv')); orbit.enableDamping = true; orbit.target.set(0, 0.8, 0);
const fit = () => { const w = $('view').clientWidth, h = $('view').clientHeight; r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); };
addEventListener('resize', fit);

let cur = null, anim = null, all = [], packs = {};
async function show(m) {
  document.querySelectorAll('#list button.on').forEach(b => b.classList.remove('on')); const b = document.querySelector(`#list button[data-f="${m.file}"]`); if (b) b.classList.add('on');
  $('info').textContent = 'Loading…';
  const obj = await lib(m.file); if (cur) scene.remove(cur);
  const wrap = new THREE.Group(); wrap.add(obj); scene.add(wrap); cur = wrap;
  // frame it: characters at 1.8 m, everything else at its own size but never tiny or huge
  const box = new THREE.Box3().setFromObject(obj), size = box.getSize(new THREE.Vector3()), big = Math.max(size.x, size.y, size.z);
  if (m.skinned) fitHeight(obj, 1.8); else if (big < 0.3 || big > 6) fitHeight(obj, Math.min(2, size.y / big * 1.5)); else obj.position.y -= box.min.y;
  const b2 = new THREE.Box3().setFromObject(wrap), c = b2.getCenter(new THREE.Vector3()), s = b2.getSize(new THREE.Vector3()).length();
  orbit.target.copy(c); cam.position.copy(c).add(new THREE.Vector3(0.7, 0.45, 1).multiplyScalar(s * 1.1)); orbit.update();
  anim = m.anims.length ? animator(obj) : null;
  $('anims').innerHTML = m.anims.map(a => `<button data-a="${a}">${a}</button>`).join('');
  const pick = m.anims.find(a => /idle/i.test(a)) || m.anims[0]; if (pick) playA(pick);
  $('info').innerHTML = `<b>${m.name}</b> · ${packs[m.pack].name} · ${m.kb} KB · ${packs[m.pack].license}`;
  $('code').textContent = `const obj = await lib('${m.file}');` + (m.anims.length ? `\nconst anim = animator(obj); anim.play('${pick}');` : '');
  history.replaceState(null, '', '#' + m.file);
}
function playA(a) { if (!anim) return; anim.play(a, 0.15); document.querySelectorAll('#anims button').forEach(b => b.classList.toggle('on', b.dataset.a === a)); }
$('anims').addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) playA(b.dataset.a); });
$('copy').onclick = () => navigator.clipboard && navigator.clipboard.writeText($('code').textContent).then(() => { $('copy').textContent = 'Copied'; setTimeout(() => $('copy').textContent = 'Copy', 1200); });
function list() {
  const q = $('q').value.toLowerCase(), p = $('pack').value;
  const ms = all.filter(m => (!p || m.pack === p) && (!q || m.name.toLowerCase().includes(q) || m.anims.some(a => a.toLowerCase().includes(q))));
  $('list').innerHTML = ms.map(m => `<button data-f="${m.file}">${m.name}${m.anims.length ? ' <i>▶</i>' : ''}</button>`).join(''); $('count').textContent = `${ms.length} models`;
}
$('list').addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (b) show(all.find(m => m.file === b.dataset.f)); });
$('q').addEventListener('input', list); $('pack').addEventListener('change', list);
// controller: left stick or d-pad steps through the list, right stick turns the model
let padT = 0, prevA = false;
const clock = new THREE.Clock();
(function frame() {
  requestAnimationFrame(frame); const dt = clock.getDelta(); anim && anim.update(dt); orbit.update(); r.render(scene, cam);
  const gp = navigator.getGamepads ? [...navigator.getGamepads()].find(g => g && g.connected) : null; if (!gp) return;
  const y = gp.axes[1] || 0, dn = gp.buttons[13] && gp.buttons[13].pressed, up = gp.buttons[12] && gp.buttons[12].pressed;
  if ((padT -= dt) <= 0 && (Math.abs(y) > 0.5 || dn || up)) { padT = 0.18; const bs = [...document.querySelectorAll('#list button')], i = bs.findIndex(b => b.classList.contains('on')), n = bs[Math.max(0, Math.min(bs.length - 1, i + (y > 0 || dn ? 1 : -1)))]; if (n) { n.click(); n.scrollIntoView({ block: 'nearest' }); } }
  const rx = gp.axes[2] || 0; if (Math.abs(rx) > 0.2 && cur) cur.rotation.y += rx * dt * 2.5;
  const a = gp.buttons[0] && gp.buttons[0].pressed; if (a && !prevA && anim) { const bs = [...document.querySelectorAll('#anims button')], i = bs.findIndex(b => b.classList.contains('on')); if (bs.length) bs[(i + 1) % bs.length].click(); } prevA = a;
})();
(async () => {
  fit(); const c = await catalog(); all = c.models; packs = c.packs;
  $('pack').innerHTML = '<option value="">All packs</option>' + Object.entries(packs).map(([k, v]) => `<option value="${k}">${v.name} (${all.filter(m => m.pack === k).length})</option>`).join('');
  list(); const want = decodeURIComponent(location.hash.slice(1)); show(all.find(m => m.file === want) || all.find(m => m.pack === 'kenney-mini-characters') || all[0]);
  window.VIEWER = { show, all: () => all, cur: () => cur, anim: () => anim };
})();
