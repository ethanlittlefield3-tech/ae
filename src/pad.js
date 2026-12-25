// ---------- pad.html: a phone as a controller for a game on a TV or laptop ----------
// Opened from the QR code on the host's screen (pad.html?room=CODE). It joins the room as a player with pad: true and
// shows whatever screen the host asks for (see kit/couch.js): a stick and a button, two sticks, one big button,
// a set of private choices, something to read, or a small form. Sticks and buttons go to the host ~40 times a second.
// No three.js, no physics: it loads in a moment on any phone.
import { CONFIG, QS } from './kit/config.js';
import { Net } from './kit/net.js';
import { LOGO_SVG } from './kit/splash.js';
import { stick } from './kit/input.js';
import { noZoom } from './kit/nozoom.js';
import { cleanFace, decodeFace, encodeFace, drawFace, INKS } from './ae/face.js';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
// (a browser set to block cookies refuses storage with an error: the page must still work, it only forgets its name)
const mem = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch { } return null; };
let saved = {}; try { saved = JSON.parse(mem('nk-me') || '{}') || {}; } catch { }
// Running from the phone's Home Screen, in a window of its own? (asked once, at the start: a page in full screen looks the same later)
const APP = !!navigator.standalone || matchMedia('(display-mode: standalone), (display-mode: fullscreen), (display-mode: minimal-ui)').matches || !!QS.get('asapp');
const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.platform || '') && navigator.maxTouchPoints > 1);
// An iPhone gives a Home Screen app a storage of its own, so the app would sit down as a stranger. It does keep the
// address it was added from, and that carries who this phone is (see appUrl): taken in once, by the app only. The same
// address opened in a browser means nothing.
if (APP && !mem('nk-uid') && QS.get('me')) { const m = readMe(QS.get('me')); if (m) { mem('nk-uid', m.uid); saved = m.me; mem('nk-me', JSON.stringify(m.me)); if (m.room) mem('nk-room', JSON.stringify(m.room)); if (m.side != null) mem('nk-side', m.side ? '1' : '0'); } }
let uid = mem('nk-uid'); if (!uid || QS.get('newuid')) { uid = Math.random().toString(36).slice(2, 12); if (!QS.get('newuid')) mem('nk-uid', uid); }
// 'nk-me' is every studio game's (they are served from one site, so one phone has one of it): a name and a colour, which the
// others read as 0xRRGGBB. AE's colour is a place in a list, so AE writes none there (it did: its friends turned up black in the
// other games), and takes out one it wrote before.
if (Number.isInteger(saved.color) && saved.color >= 0 && saved.color < 16) delete saved.color;
const me = { name: QS.get('name') || saved.name || '', color: 0, pad: true, uid };
// the body this phone built last time (head, arms, legs and a drawn face): put back on the TV's form once, when it shows.
// It has a key of AE's own: the other games write 'nk-me' back as a name and a colour, and the body and its drawing were gone
let body = null; try { body = JSON.parse(mem('ae-body') || 'null'); } catch { } if (!body || typeof body !== 'object') { body = saved.body && typeof saved.body === 'object' ? saved.body : null; if (body) mem('ae-body', JSON.stringify(body)); } // (a body from before it had its own key moves over)
const save = () => { mem('nk-me', JSON.stringify({ name: me.name, ...(saved.color != null ? { color: saved.color } : {}) })); if (body) mem('ae-body', JSON.stringify(body)); };
let net = null;

// ----- the join screen: only seen without a QR code, or when joining failed -----
$('pj').innerHTML = `<div class="nk-panel">
  <div class="nk-brand">${LOGO_SVG}<span>NUNCHUCK STUDIOS</span></div>
  <h1>${esc(CONFIG.title)}</h1>
  <p class="nk-hint">Your phone is the controller. Type the code on the big screen.</p>
  <div class="nk-row"><input id="pjcode" maxlength="5" placeholder="CODE" autocomplete="off" spellcheck="false" autocapitalize="characters"><button id="pjgo" class="nk-main">Join</button></div>
  <p class="nk-err" id="pjerr"></p></div>`;
// The app opens at the same address every night: the room it was in last counts for more, and only for one night.
const ROOM_MS = 12 * 3600e3, lastRoom = (() => { try { const r = JSON.parse(mem('nk-room') || 'null'); return r && /^[A-Z0-9]{4,5}$/.test(r.c) && Date.now() - r.t < ROOM_MS ? r.c : ''; } catch { return ''; } })();
$('pjcode').value = APP ? lastRoom || (mem('nk-room') ? '' : QS.get('room') || '').toUpperCase() : (QS.get('room') || '').toUpperCase(); $('pjcode').oninput = e => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); };

async function join() {
  if (joining) return; joining = true; try { await joinNow(); } finally { joining = false; }
}
async function joinNow() {
  const code = $('pjcode').value.trim().toUpperCase(); if (code.length < 4) { $('pjerr').textContent = 'Type the code on the big screen.'; return; }
  $('pjerr').textContent = 'Joining…'; $('pjgo').disabled = true;
  const n = new Net(); net = n; n.on('hostmsg', got); n.on('close', (why, kind) => { if (net === n) lost(why, kind); });
  try {
    await net.joinRoom(code, me); $('pjerr').textContent = ''; document.body.classList.add('playing'); document.body.classList.remove('lost'); stayOut = false; hold('');
    mem('nk-room', JSON.stringify({ c: code, t: Date.now() })); layout();
    S.v = -1; // the host counts this phone's screens from 1 again: whatever it sends first is new, even with a number seen before
    S.restored = false; // (and the seat may be a new one, with a body made up for it: see form)
    $('pname').textContent = me.name; net.send({ t: 'padev', e: 'hello' });
  } catch (e) { $('pjerr').textContent = APP && /No room|reach that room/.test(String(e)) ? 'That room is closed. Type the code on the big screen.' : String(e); net = null; try { n.leave(); } catch { } }
  $('pjgo').disabled = false;
}
$('pjgo').onclick = () => { fullscreen(); wake(); join(); }; $('pjcode').addEventListener('keydown', e => { if (e.key === 'Enter') join(); });
$('prejoin').onclick = () => { clearTimeout(retryT); if (net) return; document.body.classList.remove('lost', 'playing'); join(); };
// a dropped phone (it slept, the wifi blinked, the TV was reloaded) joins again by itself: same browser id, so it gets its seat back
let tries = 0, retryT = 0, joining = false, stayOut = false;
function lost(why, kind) {
  document.body.classList.add('lost'); const old = net; net = null; try { old && old.leave(); } catch { } letGo();
  stayOut = kind === 'kicked' || kind === 'moved'; // the host's own doing: joining again unasked would only start a fight with the other page
  $('plostwhy').textContent = (why || 'The connection dropped.') + (stayOut ? '' : ' Joining again…'); $('prejoin').textContent = kind === 'moved' ? 'Play on this page' : 'Join again';
  if (!stayOut) { tries = 0; retry(); } else sleepOk();
}
// quick tries first (the wifi blinked), then one every 8 s for about five minutes (the TV is being reloaded, or woke up late)
function retry() {
  clearTimeout(retryT); if (document.visibilityState !== 'visible') return; // a sleeping phone tries again when it wakes
  if (tries >= 30) { $('plostwhy').textContent = 'Could not get back in. Check the wifi, then tap Join again.'; sleepOk(); return; }
  retryT = setTimeout(async () => { if (joining || net) return; tries++; $('plostwhy').textContent = `Joining again… (try ${tries})`; await join(); if (!net) retry(); }, tries < 4 ? 900 * 2 ** tries : 8000);
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') { letGo(); send(); return; } // going to sleep: let go of the stick first, so the character stops
  if (net) net.checkLink(); // awake again: if the TV gave this phone up meanwhile, join again now instead of after seconds of dead buttons
  if (document.body.classList.contains('lost') && !net) { if (!stayOut) { tries = 0; retry(); } }
  else if (S.ui && (S.ui.kind === 'stick' || S.ui.kind === 'two' || S.ui.kind === 'one')) draw(); // fresh sticks: a touch that ended while the page was away can leave one stuck
});
// a page brought back by the browser's Back button has no connection any more: join again
addEventListener('pageshow', e => { if (!e.persisted || !document.body.classList.contains('playing')) return; const old = net; net = null; try { old && old.leave(); } catch { } lost('Welcome back.'); });
const hexOf = c => typeof c === 'number' ? '#' + (c >>> 0).toString(16).padStart(6, '0') : c;
function setColor(c) { if (c != null) document.documentElement.style.setProperty('--c', hexOf(c)); }

// ----- what the phone sends: two sticks, held buttons, and a press count per button -----
const S = { mx: 0, my: 0, lx: 0, ly: 0, c: [0, 0, 0, 0], ui: null, v: 0, form: null, pad: null, restored: false };
const held = new Map(); // pointerId -> button index
const buttonsDown = () => { let b = 0; for (const i of held.values()) b |= 1 << i; return b; };
const r2 = v => Math.round(v * 100) / 100;
const sig = () => `${r2(S.mx)},${r2(S.my)},${r2(S.lx)},${r2(S.ly)},${buttonsDown()},${S.c}`;
let lastSend = 0, lastSent = '';
function send() { if (!net || !net.online) return; lastSend = performance.now(); lastSent = sig(); net.send({ t: 'pad', x: r2(S.mx), y: r2(S.my), lx: r2(S.lx), ly: r2(S.ly), b: buttonsDown(), c: S.c.slice() }, true); }
const ev = (e, o) => { if (net && net.online) net.send({ t: 'padev', e, ...o }); };
// let go of every stick and button (the page is going away, or the connection dropped)
function letGo() { S.mx = S.my = S.lx = S.ly = 0; held.clear(); document.querySelectorAll('.bigb.on').forEach(b => b.classList.remove('on')); }
// A change goes out at once (66 times a second at most). With nothing new, a screen with sticks or buttons repeats itself
// 10 times a second and any other screen 4 times: "still here", which is also how the TV knows this phone has not dropped.
// (It used to send 40 times a second whatever happened: mostly the same numbers, and a real change waited for its turn.)
setInterval(() => { const live = S.ui && (S.ui.kind === 'stick' || S.ui.kind === 'two' || S.ui.kind === 'one'), dt = performance.now() - lastSend; if (sig() !== lastSent ? dt >= 15 : dt > (live ? 100 : 240)) send(); }, 16);

// ----- what the host tells the phone -----
function got(m) {
  if (m.t === 'padui') { if (m.v === S.v && S.ui) return; S.v = m.v; const was = S.ui; S.ui = m.ui || { kind: 'wait' }; if (!patch(was, S.ui)) draw(); }
  else if (m.t === 'padfb') {
    if (m.hold != null) hold(m.hold);
    if (m.msg != null) $('pmsg').textContent = m.msg;
    if (m.name != null) { $('pname').textContent = m.name; }
    if (m.hp != null) { $('php').style.display = 'block'; $('php').firstChild.style.transform = `scaleX(${Math.max(0, Math.min(1, m.hp))})`; } else if (m.hp === null) $('php').style.display = 'none';
    if (m.color != null) setColor(m.color);
    if (Array.isArray(m.dots)) { S.dots = m.dots; paintMap(); }
    if (m.vib && navigator.vibrate) navigator.vibrate(m.vib); // Android buzzes; iPhone browsers have no vibration
  }
}

// the big screen is not showing (its window is hidden or covered) and the game waits: say so over the buttons, so nobody
// thinks their phone has died. Touches still go through: a thumb already on the stick stays where it is.
function hold(text) { $('pholdwhy').textContent = text || ''; document.body.classList.toggle('held', !!text); }

// ----- the screens -----
// same stick screen with new words (GRAB -> LET GO, a new hint): change the words in place, so a thumb on the stick keeps moving
function patch(a, b) {
  if (!a || !b || a.kind !== b.kind || (b.kind !== 'stick' && b.kind !== 'two')) return false;
  const nb = k => (k.buttons || []).slice(0, 2).length; if (nb(a) !== nb(b) || JSON.stringify(a.links || []) !== JSON.stringify(b.links || [])) return false;
  const th = b.theme || {}; document.body.style.setProperty('--acc', th.acc || 'var(--c,#ff6a2b)'); document.body.style.setProperty('--pbg', th.bg || '#0E1512');
  const h = document.querySelectorAll('#scr .zhint'); if (h[0]) h[0].textContent = b.hint || 'Move'; if (h[1]) h[1].textContent = b.hint2 || 'Aim';
  (b.buttons || []).slice(0, 2).forEach((x, i) => { const e = document.querySelector(`#scr .bigb[data-i="${i}"]`), t = label(x); if (e && e.innerHTML !== t) e.innerHTML = t; });
  return true;
}
// A pad button (ui.pads) is sent by the press. The click a mouse makes of the same press is thrown away wherever it lands:
// the TV may have put up another screen in between, and the click would press whatever lies there now.
let pressed = false;
addEventListener('pointerdown', () => { pressed = false; }, true);
addEventListener('click', e => { if (!pressed || !e.detail) return; pressed = false; e.stopImmediatePropagation(); e.preventDefault(); }, true); // (Enter's click has detail 0)
function draw() { paint(); layout(); }
function paint() {
  const ui = S.ui, scr = $('scr'); held.clear(); S.mx = S.my = S.lx = S.ly = 0; scr.className = ui.kind || '';
  const th = ui.theme || {}; document.body.style.setProperty('--acc', th.acc || 'var(--c,#ff6a2b)'); document.body.style.setProperty('--pbg', th.bg || '#0E1512');
  if (ui.kind === 'stick' || ui.kind === 'two') {
    const btns = (ui.buttons || []).slice(0, 2);
    scr.innerHTML = `<div class="zone l" id="zl"><div class="stk" id="sl"><b></b></div><div class="zhint">${esc(ui.hint || 'Move')}</div></div>
      <div class="zone r${btns.length === 2 ? ' two' : ''}" id="zr">${ui.kind === 'two' ? `<div class="stk" id="sr"><b></b></div><div class="zhint">${esc(ui.hint2 || 'Aim')}</div>` : btns.map((b, i) => `<div class="bigb" data-i="${i}">${label(b)}</div>`).join('')}</div>`;
    const links = (ui.links || []).filter(o => !(o.app && APP));
    if (links.length) { // small buttons along the top (START, CHANGE MY BODY): they send a pick like a menu does
      const l = document.createElement('div'); l.className = 'opts links'; l.innerHTML = links.map(o => `<button data-id="${esc(o.id)}"${o.share ? ' data-share' : ''}${o.app ? ' data-app' : ''}>${esc(o.label)}</button>`).join(''); scr.appendChild(l);
      l.addEventListener('pointerdown', e => e.stopPropagation()); l.onclick = e => { const b = e.target.closest('button[data-id]'); if (!b) return; if (navigator.vibrate) navigator.vibrate(10); if (b.dataset.app != null) appSheet(true); else if (b.dataset.share != null) invite(b); else ev('pick', { id: b.dataset.id, v: S.v }); };
      scr.classList.add('haslinks'); linkStrip();
    }
    zone($('zl'), $('sl'), (x, y) => { S.mx = x; S.my = y; });
    if (ui.kind === 'two') zone($('zr'), $('sr'), (x, y) => { S.lx = x; S.ly = y; });
  } else if (ui.kind === 'one') {
    scr.innerHTML = `<div class="bigb" data-i="0">${label(ui.label || ui.buttons && ui.buttons[0] || 'GO')}</div>`;
  } else if (ui.kind === 'pick' && ui.pads) { // a pick made in a hurry (a reaction game): the options fill the whole phone and are sent the moment a finger lands
    // cols: how many side by side, wide: how many when the phone lies sideways (cols if left out)
    // icon: a picture as an SVG path in a 100 x 100 box (letters, numbers and dots only, or it is left out)
    const icon = o => typeof o.icon === 'string' && /^[MLHVCSQAZmlhvcsqaz0-9 .,-]{1,1500}$/.test(o.icon) ? `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="${o.icon}"/></svg>` : '';
    scr.innerHTML = `${ui.title ? `<h2 class="padh">${esc(ui.title)}</h2>` : ''}<div class="opts pads" style="--cols:${ui.cols || 2};--colsw:${ui.wide || ui.cols || 2}">${(ui.options || []).map(o => `<button data-id="${esc(o.id)}"${o.color ? ` style="--oc:${esc(hexOf(o.color))}"` : ''}${o.off ? ' disabled' : ''} class="padb${o.id === ui.sel ? ' sel' : ''}">${icon(o)}<span>${esc(o.label)}${o.sub ? `<small>${esc(o.sub)}</small>` : ''}</span></button>`).join('')}</div>`;
    scr.classList.add('padded');
    const go = b => { if (!b || b.disabled) return; if (navigator.vibrate) navigator.vibrate(10); if (!ui.keep) scr.querySelectorAll('.padb').forEach(x => x.classList.toggle('sel', x === b)); ev('pick', { id: b.dataset.id, v: S.v }); };
    const root = scr.querySelector('.pads');
    root.addEventListener('pointerdown', e => { const b = e.target.closest('.padb'); if (!b || e.button) return; pressed = true; go(b); });
    root.onclick = e => go(e.target.closest('.padb')); // (a click that no press came before: Enter on a keyboard, a screen reader)
  } else if (ui.kind === 'pick') {
    const opts = (ui.options || []).filter(o => !(o.app && APP)), old = scr.querySelector('.sheet'), y0 = ui.stay && old ? old.scrollTop : 0; // stay: a list tapped again and again keeps its scroll
    scr.innerHTML = `<div class="sheet${ui.card ? ' card' : ''}">${ui.card ? `<div class="read"><h2>${esc(ui.title || '')}</h2><div class="body">${controls(ui.body)}</div></div>` : `${ui.title ? `<h2>${esc(ui.title)}</h2>` : ''}${pages(ui)}${ui.body ? `<div class="body">${esc(ui.body)}</div>` : ''}`}
      <div class="opts" style="--cols:${ui.cols || (opts.length > 4 ? 2 : opts.length > 1 && opts.every(o => String(o.label).length < 9) ? 2 : 1)}${ui.wide ? `;--colsw:${ui.wide | 0}` : ''}">${opts.map(o => o.head ? `<div class="ohead" data-h="${esc(o.id)}"${o.color ? ` style="--oc:${esc(hexOf(o.color))}"` : ''}>${esc(o.label)}${o.sub ? `<small>${esc(o.sub)}</small>` : ''}</div>` /* a heading in a long list (the menu's kinds) */ : `<button data-id="${esc(o.id)}"${o.share ? ' data-share' : ''}${o.app ? ' data-app' : ''}${o.color ? ` style="--oc:${esc(hexOf(o.color))}"` : ''}${o.off ? ' disabled' : ''} class="${o.id === ui.sel || (ui.sels || []).includes(o.id) ? 'sel' : ''}">${esc(o.label)}${o.sub ? `<small>${esc(o.sub)}</small>` : ''}</button>`).join('')}</div>
      ${ui.sub ? `<div class="sub">${esc(ui.sub)}</div>` : ''}</div>`;
    if (mapOf(ui)) { const sh = scr.querySelector('.sheet'), d = document.createElement('div'); d.className = 'pmap'; d.appendChild(document.createElement('canvas')); sh.classList.add('hasmap'); sh.prepend(d); } else S.dots = null;
    if (y0) scr.querySelector('.sheet').scrollTop = y0;
    scr.querySelector('.opts').onclick = e => { const b = e.target.closest('button[data-id]'); if (!b || b.disabled) return; if (navigator.vibrate) navigator.vibrate(10); if (b.dataset.app != null) { appSheet(true); return; } if (b.dataset.share != null) { invite(b); return; } if (!ui.keep) { scr.querySelectorAll('.opts button').forEach(x => x.classList.remove('sel')); b.classList.add('sel'); } ev('pick', { id: b.dataset.id, v: S.v }); };
  } else if (ui.kind === 'text') {
    scr.innerHTML = `<div class="sheet">${ui.title ? `<h2>${esc(ui.title)}</h2>` : ''}${pages(ui)}${ui.body ? `<div class="body">${esc(ui.body)}</div>` : ''}${ui.sub ? `<div class="sub">${esc(ui.sub)}</div>` : ''}</div>`;
  } else if (ui.kind === 'form') form(ui, scr);
  else scr.innerHTML = `<div class="sheet center"><h2>${esc(ui.title || 'Watch the big screen')}</h2>${ui.body ? `<div class="body">${esc(ui.body)}</div>` : ''}${ui.sub ? `<div class="sub">${esc(ui.sub)}</div>` : ''}</div>`;
}
// A pick screen may carry a map: { rows: ['..#', ...] (top row first, a letter a square), pal: { letter: [colour, word, the
// word's colour] }, top: 'ABC' (over the columns), side: ['3', '2', ...] (beside the rows) }. It is one canvas that always fits
// whole, beside the buttons or above them. What moves on it comes with the top bar's words (status dots: [[column, row,
// colour, letter], ...], in squares), so a dot that moves never draws the screen again under a thumb.
const mapOf = ui => { const M = ui && ui.map, R = M && M.rows; return M && M.pal && Array.isArray(R) && R.length > 0 && R.length <= 40 && R.every(r => typeof r === 'string' && r.length === R[0].length) && R[0].length > 0 && R[0].length <= 40 ? M : null; };
function paintMap() {
  const box = document.querySelector('#scr .pmap'), M = mapOf(S.ui); if (!box || !M) return;
  const cv = box.firstChild, R = M.rows, nc = R[0].length, nr = R.length, W = box.clientWidth, H = box.clientHeight, ax = Array.isArray(M.side) ? 0.62 : 0, ay = M.top ? 0.62 : 0; if (W < 20 || H < 20) return;
  const ch = Math.min(H / (nr + ay), W / (nc + ax)), cw = Math.min(W / (nc + ax), ch * 1.5), w = Math.floor(cw * (nc + ax)), h = Math.floor(ch * (nr + ay)), k = Math.min(3, devicePixelRatio || 1), g = cv.getContext('2d'), F = getComputedStyle(document.body).fontFamily;
  if (cv.width !== Math.round(w * k) || cv.height !== Math.round(h * k)) { cv.width = Math.round(w * k); cv.height = Math.round(h * k); cv.style.width = w + 'px'; cv.style.height = h + 'px'; }
  g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, w, h); g.textAlign = 'center'; g.textBaseline = 'middle';
  const x0 = ax * cw, y0 = ay * ch, word = (t, x, y, px, c, mw) => { g.font = `800 ${px}px ${F}`; const tw = g.measureText(t).width; if (tw > mw) g.font = `800 ${px * mw / tw}px ${F}`; g.fillStyle = c; g.fillText(t, x, y); };
  R.forEach((row, r) => [...row].forEach((t, c) => { const p = M.pal[t]; if (!p) return; const x = x0 + c * cw, y = y0 + r * ch;
    g.fillStyle = p[0]; g.fillRect(x + 1, y + 1, cw - 2, ch - 2); if (p[1]) word(p[1], x + cw / 2, y + ch / 2 + 1, ch * 0.62, p[2] || '#fff', cw * 0.84); }));
  if (M.top) [...String(M.top)].slice(0, nc).forEach((t, c) => word(t, x0 + (c + 0.5) * cw, y0 / 2, ch * 0.5, '#EDF3EA', cw));
  if (ax) M.side.slice(0, nr).forEach((t, r) => word(t, x0 / 2, y0 + (r + 0.5) * ch + 1, ch * 0.5, '#EDF3EA', x0 * 0.9));
  for (const [c, r, col, t] of S.dots || []) { const q = ch * 0.44, x = Math.min(w - q - 2, Math.max(x0 + q, x0 + (c + 0.5) * cw)), y = Math.min(h - q - 2, Math.max(y0 + q, y0 + (r + 0.5) * ch)); g.beginPath(); g.arc(x, y, q, 0, Math.PI * 2); g.fillStyle = hexOf(col); g.fill(); g.lineWidth = Math.max(2, ch * 0.09); g.strokeStyle = '#0E1512'; g.stroke(); if (t) word(t, x, y + 1, ch * 0.56, '#0E1512', q * 1.6); }
}
// the strip the links sit in is as tall as they are (they wrap to two rows on a narrow phone)
function linkStrip() { const l = document.querySelector('#scr .opts.links'); if (l) $('scr').style.setProperty('--linksh', (l.offsetHeight + 12) + 'px'); }
// An option or link with share: true passes the room on instead of telling the host: the phone's own share sheet
// (a text, a group chat) with the join link, or the clipboard where there is no sheet. The friend who opens the link is in.
function joinLink() { const u = new URL(location.href); u.search = ''; u.hash = ''; u.searchParams.set('room', (net && net.code) || $('pjcode').value); for (const k of ['net', 'peerhost', 'peerport', 'turn']) if (QS.get(k)) u.searchParams.set(k, QS.get(k)); return u.toString(); }
async function invite(b) {
  const url = joinLink(), was = b.innerHTML, say = t => { b.textContent = t; setTimeout(() => { if (b.isConnected) b.innerHTML = was; }, 1800); };
  if (navigator.share) { try { await navigator.share({ title: CONFIG.title, text: `Join us on ${CONFIG.title}: room ${(net && net.code) || ''}`, url }); return; } catch (e) { if (e && e.name === 'AbortError') return; } } // (AbortError: they closed the sheet)
  try { await navigator.clipboard.writeText(url); say('LINK COPIED'); } catch { say(url.replace(/^https?:\/\//, '')); }
}
const label = b => { const o = typeof b === 'string' ? { label: b } : b || {}; return `<span>${esc(o.label)}${o.sub ? `<small>${esc(o.sub)}</small>` : ''}</span>`; };
// what the buttons do, a line each ('Stick: run'), with a line in capitals over each role's own (card: true: the words and the
// buttons share the page, so READY never has to be scrolled for)
const controls = t => String(t || '').split('\n').map(l => { const m = /^([^:.]{1,34}):\s+(.+)$/.exec(l); return !l.trim() ? '<div class="gap"></div>' : l.length < 24 && l === l.toUpperCase() && !m ? `<div class="who">${esc(l)}</div>` : m ? `<div><b>${esc(m[1])}:</b> ${esc(m[2])}</div>` : `<div>${esc(l)}</div>`; }).join('');
const pages = ui => (ui.pages || []).map(p => `<div class="page"><b>${esc(p.head || '')}</b>${esc(p.text)}</div>`).join('');

// ----- how the page lies in the hand -----
// Sideways is the better way to hold a game's buttons, and most iPhones have their rotation locked. So a page that is
// upright can be drawn a quarter turned (body.side): TURN in the top bar does it, this phone remembers it, and the app on
// the Home Screen starts that way. A form (its keyboard comes up upright) and the join screen are never turned, and once
// the browser itself goes sideways there is nothing to turn.
let sideways = mem('nk-side') === '1' || (APP && mem('nk-side') !== '0'), side = false;
const TURN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="9" width="10" height="13" rx="2"/><path d="M8 4h7a5 5 0 0 1 5 5v5M17 11.5l3 3 3-3"/></svg>';
function layout() {
  const W = innerWidth, H = innerHeight, up = H > W, can = up && !!S.ui && S.ui.kind !== 'form' && document.body.classList.contains('playing');
  const b = document.body, r = document.documentElement.style; side = can && sideways;
  r.setProperty('--vw', W + 'px'); r.setProperty('--vh', H + 'px');
  b.classList.toggle('side', side); b.classList.toggle('land', side || !up); b.classList.toggle('canside', can);
  $('pside').innerHTML = TURN + (side ? 'UPRIGHT' : 'TURN'); linkStrip(); fitSticks(); paintMap();
}
$('pside').onclick = () => { sideways = !side; mem('nk-side', sideways ? '1' : '0'); letGo(); send(); draw(); };
addEventListener('resize', layout); if (matchMedia) matchMedia('(orientation: portrait)').addEventListener('change', layout);

// A stick that stands still. It used to jump to wherever the thumb landed and to trail a thumb that slid past its edge,
// so "straight ahead" was somewhere else at every touch. Now its middle is one place on the glass, it is as big as its
// half of the page allows, and a thumb anywhere in that half counts from that middle.
let full = 64; // px of thumb from the middle to full tilt: far enough to hold a half tilt on purpose, near enough for a thumb that rests
function fitSticks() {
  for (const k of document.querySelectorAll('#scr .stk')) {
    const z = k.parentElement, d = Math.round(Math.max(130, Math.min(z.clientHeight * 0.74, z.clientWidth * 0.84, 260))); k.style.setProperty('--d', d + 'px'); full = Math.min(64, d * 0.36);
  }
}
function zone(el, knob, out) {
  let id = null;
  const at = e => {
    const r = knob.getBoundingClientRect(), sx = (e.clientX - r.left - r.width / 2) / full, sy = (e.clientY - r.top - r.height / 2) / full;
    let dx = side ? sy : sx, dy = side ? -sx : sy; const m = Math.hypot(dx, dy); if (m > 1) { dx /= m; dy /= m; } // (turned a quarter: the page's right is the glass's down)
    const [x, y] = stick(dx, dy, 0.14, 1.15); out(x, -y); knob.firstChild.style.transform = `translate(${dx * full}px,${dy * full}px)`;
  };
  el.addEventListener('pointerdown', e => {
    if (id != null) return; id = e.pointerId; try { el.setPointerCapture(id); } catch { } knob.classList.add('on'); at(e); send(); e.preventDefault();
  });
  el.addEventListener('pointermove', e => { if (e.pointerId !== id) return; at(e); if (performance.now() - lastSend >= 15 && sig() !== lastSent) send(); }); // with the touch itself, not with the next tick of the clock above
  const up = e => { if (e.pointerId !== id) return; id = null; out(0, 0); knob.classList.remove('on'); knob.firstChild.style.transform = ''; send(); };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('lostpointercapture', up);
}
// buttons: held state plus a press count each, so a quick tap is never lost between packets
// the big buttons: one listener for the whole page, whatever the screen shows (one was added with every screen that is a
// single button, and after a few of those a tap counted two, three, four times)
$('scr').addEventListener('pointerdown', e => {
  const b = e.target.closest('.bigb'); if (!b) return; e.preventDefault(); const i = +b.dataset.i;
  held.set(e.pointerId, i); b.classList.add('on'); S.c[i] = (S.c[i] + 1) & 255; send(); if (navigator.vibrate) navigator.vibrate(8);
});
const release = e => { const i = held.get(e.pointerId); if (i == null) return; held.delete(e.pointerId); if (![...held.values()].includes(i)) document.querySelectorAll(`.bigb[data-i="${i}"]`).forEach(b => b.classList.remove('on')); send(); };
addEventListener('pointerup', release); addEventListener('pointercancel', release);

// a small form: rows that step through a list, colour dots, a name, and a button that says "done"
function form(ui, scr) {
  const V = S.form = { ...(ui.values || {}) }; let done = !!ui.done, t = 0;
  const push = now => { clearTimeout(t); t = setTimeout(() => ev('form', { values: V, done }), now ? 0 : 80); };
  const keep = () => { if (!(ui.rows || []).some(r => r.id === 'head')) return; body = { head: V.head | 0, arms: V.arms | 0, legs: V.legs | 0, ...(cleanFace(V.face) ? { face: V.face } : {}) }; save(); };
  // the first body form since this phone joined: last time's body. (Since it joined, not since the page opened: a phone that lost
  // its seat while its page stayed open, 35 seconds in another app on the line-up, sat down again in a made-up body, and the
  // first arrow it tapped then saved that body over its own, drawing and all)
  if (body && !S.restored && (ui.rows || []).some(r => r.id === 'head')) {
    S.restored = true; let changed = false;
    for (const r of ui.rows) { const k = r.id, v = body[k]; if (Number.isInteger(v) && v >= 0 && v < r.options.length && v !== V[k]) { V[k] = v; changed = true; } }
    if (cleanFace(body.face) && body.face !== V.face) { V.face = body.face; changed = true; }
    if (changed) { done = false; ev('form', { values: { head: V.head, arms: V.arms, legs: V.legs, ...(V.face ? { face: V.face } : {}) }, done }); } // (only what was put back: a form the TV sends again holds the name it was first built with)
  }
  const paint = () => {
    scr.innerHTML = `<div class="sheet">${ui.title ? `<h2>${esc(ui.title)}</h2>` : ''}
      ${ui.name ? `<input id="fname" maxlength="10" placeholder="YOUR NAME" autocomplete="off" spellcheck="false" autocapitalize="characters" value="${esc(V.name || '')}">` : ''}
      ${(ui.rows || []).map(r => `<div class="frow" data-r="${esc(r.id)}"><span>${esc(r.label)}</span><button data-d="-1" aria-label="Previous">◀</button><b>${esc(r.options[V[r.id] | 0])}</b><button data-d="1" aria-label="Next">▶</button></div>`).join('')}
      ${ui.colors ? `<div class="fcols">${ui.colors.map((c, i) => `<button data-c="${i}" style="--oc:${esc(hexOf(c))}" class="${i === (V.color | 0) ? 'sel' : ''}"${(ui.taken || []).includes(i) && i !== (V.color | 0) ? ' disabled' : ''} aria-label="Color"></button>`).join('')}</div>` : ''}
      ${ui.draw ? `<button data-draw>${esc(ui.draw)}</button>` : ''}
      ${ui.random ? `<button data-rand>${esc(ui.random)}</button>` : ''}
      <button class="go${done ? ' done' : ''}" data-go>${esc(done ? (ui.submitted || 'READY!') : (ui.submit || 'DONE'))}</button>
      ${APP ? '' : '<button class="getapp" data-app>PUT AE ON YOUR HOME SCREEN</button>'}
      ${ui.sub ? `<div class="sub">${esc(ui.sub)}</div>` : ''}</div>`;
    const n = $('fname'); if (n) n.oninput = () => { V.name = n.value.toUpperCase().replace(/[^A-Z0-9 ]/g, '').slice(0, 10); me.name = V.name; save(); $('pname').textContent = V.name; push(); };
  };
  paint();
  const drawn = f => { // back from the plate: f is the drawing (null: BACK, nothing changes)
    if (f != null) { if (f) { V.face = f; V.head = ui.drawHead | 0; } else V.face = ''; done = false; keep(); push(true); }
    paint();
  };
  scr.onclick = e => {
    if (S.pad && S.pad.open) return; // (the plate is up: its own buttons answer)
    const b = e.target.closest('button'); if (!b) return; if (navigator.vibrate) navigator.vibrate(8);
    const row = b.closest('.frow');
    if (row) { const r = ui.rows.find(x => x.id === row.dataset.r), n = r.options.length; V[r.id] = ((V[r.id] | 0) + +b.dataset.d + n) % n; row.querySelector('b').textContent = r.options[V[r.id]]; done = false; scr.querySelector('.go').className = 'go'; scr.querySelector('.go').textContent = ui.submit || 'DONE'; keep(); push(); }
    else if (b.dataset.c != null) { V.color = +b.dataset.c; done = false; setColor(ui.colors[V.color]); me.color = V.color; paint(); push(); }
    else if (b.dataset.rand != null) { for (const r of ui.rows || []) { const n = r.options.length - (r.id === 'head' && ui.draw != null && !cleanFace(V.face) && (ui.drawHead | 0) === r.options.length - 1 ? 1 : 0); V[r.id] = Math.floor(Math.random() * n); } done = false; keep(); paint(); push(); } // (no drawing yet: the plate head is left out)
    else if (b.dataset.draw != null) { S.pad = null; facePad(V, scr, drawn); }
    else if (b.dataset.app != null) appSheet(true);
    else if (b.dataset.go != null) { if (!APP && !IOS && matchMedia('(pointer: coarse)').matches) fullscreen(); done = !done; paint(); push(true); }
  };
  if (S.pad && S.pad.open) facePad(V, scr, drawn); // the TV sent the form again while the plate was up: back to the drawing
}
// ----- draw your own face: a marker on a paper plate. The strokes go to the TV as a short string (ae/face.js) -----
function facePad(V, scr, back) {
  const P = S.pad = S.pad && S.pad.open ? S.pad : { strokes: decodeFace(V.face || ''), ink: 'k' }; P.open = true;
  scr.innerHTML = `<div class="dpad"><div class="dwrap"><canvas class="dcan" width="512" height="512"></canvas></div>
    <div class="dside"><h2>Draw your face</h2><div class="dinks">${Object.keys(INKS).map(k => `<button data-ink="${k}" style="--oc:${INKS[k]}" class="${k === P.ink ? 'sel' : ''}" aria-label="Ink"></button>`).join('')}</div>
      <div class="drow"><button data-undo>UNDO</button><button data-clear>CLEAR</button></div>
      <button class="go" data-use>USE THIS FACE</button><button data-back>BACK</button><div class="sub">One finger draws. It goes on a paper plate on your head.</div></div></div>`;
  const cv = scr.querySelector('.dcan'), x = cv.getContext('2d');
  const paint = () => { x.clearRect(0, 0, 512, 512); x.fillStyle = '#fbf7ee'; x.beginPath(); x.arc(256, 256, 256, 0, Math.PI * 2); x.fill(); drawFace(x, '', 512, P.strokes); };
  paint();
  let cur = null, pid = null;
  const at = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height].map(v => Math.max(0, Math.min(63, Math.round(v * 63)))); };
  cv.addEventListener('pointerdown', e => { if (pid != null) return; pid = e.pointerId; try { cv.setPointerCapture(pid); } catch { } e.preventDefault(); cur = { ink: P.ink, pts: [at(e)] }; P.strokes.push(cur); paint(); });
  cv.addEventListener('pointermove', e => { if (e.pointerId !== pid || !cur) return; const p = at(e), l = cur.pts[cur.pts.length - 1]; if (p[0] !== l[0] || p[1] !== l[1]) { cur.pts.push(p); paint(); } });
  const up = e => { if (e.pointerId === pid) { pid = null; cur = null; } };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('lostpointercapture', up);
  scr.querySelector('.dside').onclick = e => {
    const b = e.target.closest('button'); if (!b) return; e.stopPropagation(); if (navigator.vibrate) navigator.vibrate(8);
    if (b.dataset.ink) { P.ink = b.dataset.ink; scr.querySelectorAll('.dinks button').forEach(o => o.classList.toggle('sel', o === b)); }
    else if (b.dataset.undo != null) { P.strokes.pop(); paint(); }
    else if (b.dataset.clear != null) { P.strokes.length = 0; paint(); }
    else if (b.dataset.use != null) { P.open = false; back(encodeFace(P.strokes)); }
    else if (b.dataset.back != null) { P.open = false; back(null); }
  };
}
// ----- the controller on the phone's Home Screen: no address bar, the whole glass for the buttons -----
// Android (Chrome, Edge, Samsung) installs it from the manifest, with a button of our own once the browser allows it. An
// iPhone has no such button, so the sheet says where to tap; and it gets no manifest, because without one it keeps the
// address the page has at that moment. While the sheet is up that address carries this phone's id, name and body.
const b64 = s => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
function readMe(s) {
  try {
    const m = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(String(s).replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))));
    if (!m || typeof m.uid !== 'string' || !/^[a-z0-9]{4,24}$/i.test(m.uid)) return null;
    return { uid: m.uid, me: m.me && typeof m.me === 'object' ? m.me : {}, room: m.room && typeof m.room.c === 'string' && +m.room.t ? { c: m.room.c, t: +m.room.t } : null, side: m.side };
  } catch { return null; }
}
function appUrl() { const u = new URL(joinLink()); u.searchParams.set('me', b64(JSON.stringify({ uid, me: { name: me.name, color: me.color, ...(body ? { body } : {}) }, room: { c: (net && net.code) || $('pjcode').value, t: Date.now() } }))); return u.toString(); }
let install = null, was = '';
if (!IOS) { const l = document.createElement('link'); l.rel = 'manifest'; l.href = 'pad.webmanifest'; document.head.appendChild(l); }
addEventListener('beforeinstallprompt', e => { e.preventDefault(); install = e; if (document.body.classList.contains('app')) appSheet(true); });
addEventListener('appinstalled', () => { install = null; appSheet(false); });
const SHARE = '<svg class="sh" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V3M8 6.5 12 3l4 3.5M7 10H5v11h14V10h-2"/></svg>';
function appSheet(on) {
  if (on && !was) { was = location.href; if (IOS) try { history.replaceState(null, '', appUrl()); } catch { } }
  if (!on && was) { if (IOS) try { history.replaceState(null, '', was); } catch { } was = ''; }
  document.body.classList.toggle('app', on); if (!on) return; letGo(); send();
  $('pappin').innerHTML = `<h2>AE on your Home Screen</h2><p>It opens full screen with bigger buttons, and lies sideways even when your phone's rotation is locked.</p>
    ${IOS ? `<ol><li>Tap <b>Share</b> ${SHARE} in Safari. On newer iPhones it is behind the <b>•••</b> button.</li><li>Scroll down and tap <b>Add to Home Screen</b>, then <b>Add</b>.</li><li>Open <b>AE</b> from your Home Screen. You keep your seat and your body.</li></ol>`
      : install ? '' : '<ol><li>Open your browser\'s menu <b>⋮</b></li><li>Tap <b>Add to Home screen</b> or <b>Install app</b>.</li><li>Open <b>AE</b> from there. You keep your seat and your body.</li></ol>'}
    <p>Next time, open it and type the code on the big screen.</p>
    <div class="nk-row">${install && !IOS ? '<button data-in class="nk-main">ADD IT</button>' : ''}<button data-x>${install && !IOS ? 'NOT NOW' : 'CLOSE'}</button></div>`;
}
$('papp').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.in != null && install) { const p = install; install = null; try { p.prompt(); } catch { } } appSheet(false); };
window.PAD = { S, send, held, get net() { return net; }, uid, joinLink, appUrl, appSheet, get side() { return side; }, get full() { return full; }, get app() { return APP; }, get zoomed() { return !!zoom && zoom.zoomed; } }; // for the headless test

// ----- keep the phone awake and full screen while it is a controller -----
let lock = null;
function sleepOk() { if (lock) lock.release().catch(() => { }); } // (a phone that has given up on the room, or was sent away: it lay lit on the table until somebody locked it. The next touch keeps it awake again)
async function wake() { try { if ('wakeLock' in navigator && !lock) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } } catch { } }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && document.body.classList.contains('playing')) wake(); });
function fullscreen() { if (QS.get('nofs')) return; try { const el = document.documentElement, p = el.requestFullscreen ? el.requestFullscreen({ navigationUI: 'hide' }) : null; if (p && p.catch) p.catch(() => { }); } catch { } }
// the first touch anywhere keeps the screen on (browsers only allow that after a touch)
addEventListener('pointerdown', () => { wake(); }, { passive: true });
addEventListener('contextmenu', e => e.preventDefault());
// No zoom by accident: to the browser, mashing a button is a double tap and two thumbs moving apart are a pinch (see
// kit/nozoom.js). If the page is zoomed anyway it says so, and a tap on that bar opens the page afresh, the one thing that
// always resets the zoom (a plain reload brings the zoom back). The phone comes back as the same player: same browser id.
const zoom = noZoom({ surface: '.zone, .bigb, .padb, .dcan', reset: () => { const u = new URL(location.href), code = (net && net.code) || $('pjcode').value; if (code) u.searchParams.set('room', code); u.searchParams.set('z', Date.now().toString(36)); location.replace(u.href); } });
layout();
// from the QR code the room is in the address (and the app knows the room it was in tonight): join straight away
if ($('pjcode').value) join(); else if (APP) $('pjcode').focus();
