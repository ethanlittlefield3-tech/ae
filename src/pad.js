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
let uid = mem('nk-uid'); if (!uid || QS.get('newuid')) { uid = Math.random().toString(36).slice(2, 12); if (!QS.get('newuid')) mem('nk-uid', uid); }
const me = { name: QS.get('name') || saved.name || '', color: saved.color ?? 0, pad: true, uid };
// the body this phone built last time (head, arms, legs and a drawn face): put back on the TV's form once, when it shows
let body = saved.body && typeof saved.body === 'object' ? saved.body : null;
const save = () => mem('nk-me', JSON.stringify({ name: me.name, color: me.color, ...(body ? { body } : {}) }));
let net = null;

// ----- the join screen: only seen without a QR code, or when joining failed -----
$('pj').innerHTML = `<div class="nk-panel">
  <div class="nk-brand">${LOGO_SVG}<span>NUNCHUCK STUDIOS</span></div>
  <h1>${esc(CONFIG.title)}</h1>
  <p class="nk-hint">Your phone is the controller. Type the code on the big screen.</p>
  <div class="nk-row"><input id="pjcode" maxlength="5" placeholder="CODE" autocomplete="off" spellcheck="false" autocapitalize="characters"><button id="pjgo" class="nk-main">Join</button></div>
  <p class="nk-err" id="pjerr"></p></div>`;
$('pjcode').value = (QS.get('room') || '').toUpperCase(); $('pjcode').oninput = e => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); };

async function join() {
  if (joining) return; joining = true; try { await joinNow(); } finally { joining = false; }
}
async function joinNow() {
  const code = $('pjcode').value.trim().toUpperCase(); if (code.length < 4) { $('pjerr').textContent = 'Type the code on the big screen.'; return; }
  $('pjerr').textContent = 'Joining…'; $('pjgo').disabled = true;
  const n = new Net(); net = n; n.on('hostmsg', got); n.on('close', (why, kind) => { if (net === n) lost(why, kind); });
  try {
    await net.joinRoom(code, me); $('pjerr').textContent = ''; document.body.classList.add('playing'); document.body.classList.remove('lost'); stayOut = false; hold('');
    S.v = -1; // the host counts this phone's screens from 1 again: whatever it sends first is new, even with a number seen before
    $('pname').textContent = me.name; net.send({ t: 'padev', e: 'hello' });
  } catch (e) { $('pjerr').textContent = String(e); net = null; try { n.leave(); } catch { } }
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
  if (!stayOut) { tries = 0; retry(); }
}
// quick tries first (the wifi blinked), then one every 8 s for about five minutes (the TV is being reloaded, or woke up late)
function retry() {
  clearTimeout(retryT); if (document.visibilityState !== 'visible') return; // a sleeping phone tries again when it wakes
  if (tries >= 30) { $('plostwhy').textContent = 'Could not get back in. Check the wifi, then tap Join again.'; return; }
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
function draw() {
  const ui = S.ui, scr = $('scr'); held.clear(); S.mx = S.my = S.lx = S.ly = 0; scr.className = ui.kind || '';
  const th = ui.theme || {}; document.body.style.setProperty('--acc', th.acc || 'var(--c,#ff6a2b)'); document.body.style.setProperty('--pbg', th.bg || '#0E1512');
  if (ui.kind === 'stick' || ui.kind === 'two') {
    const btns = (ui.buttons || []).slice(0, 2);
    scr.innerHTML = `<div class="zone l" id="zl"><div class="stk" id="sl"><b></b></div><div class="zhint">${esc(ui.hint || 'Move')}</div></div>
      <div class="zone r${btns.length === 2 ? ' two' : ''}" id="zr">${ui.kind === 'two' ? `<div class="stk" id="sr"><b></b></div><div class="zhint">${esc(ui.hint2 || 'Aim')}</div>` : btns.map((b, i) => `<div class="bigb" data-i="${i}">${label(b)}</div>`).join('')}</div>`;
    if (ui.links && ui.links.length) { // small buttons along the top (START, CHANGE MY BODY): they send a pick like a menu does
      const l = document.createElement('div'); l.className = 'opts links'; l.innerHTML = ui.links.map(o => `<button data-id="${esc(o.id)}"${o.share ? ' data-share' : ''}>${esc(o.label)}</button>`).join(''); scr.appendChild(l);
      l.addEventListener('pointerdown', e => e.stopPropagation()); l.onclick = e => { const b = e.target.closest('button[data-id]'); if (!b) return; if (navigator.vibrate) navigator.vibrate(10); if (b.dataset.share != null) invite(b); else ev('pick', { id: b.dataset.id, v: S.v }); };
      scr.classList.add('haslinks'); linkStrip();
    }
    zone($('zl'), $('sl'), (x, y) => { S.mx = x; S.my = y; });
    if (ui.kind === 'two') zone($('zr'), $('sr'), (x, y) => { S.lx = x; S.ly = y; }); else buttons($('zr'));
  } else if (ui.kind === 'one') {
    scr.innerHTML = `<div class="bigb" data-i="0">${label(ui.label || ui.buttons && ui.buttons[0] || 'GO')}</div>`; buttons(scr);
  } else if (ui.kind === 'pick') {
    const opts = ui.options || [], old = scr.querySelector('.sheet'), y0 = ui.stay && old ? old.scrollTop : 0; // stay: a list tapped again and again keeps its scroll
    scr.innerHTML = `<div class="sheet">${ui.title ? `<h2>${esc(ui.title)}</h2>` : ''}${pages(ui)}${ui.body ? `<div class="body">${esc(ui.body)}</div>` : ''}
      <div class="opts" style="--cols:${ui.cols || (opts.length > 4 ? 2 : opts.length > 1 && opts.every(o => String(o.label).length < 9) ? 2 : 1)}">${opts.map(o => o.head ? `<div class="ohead" data-h="${esc(o.id)}"${o.color ? ` style="--oc:${esc(hexOf(o.color))}"` : ''}>${esc(o.label)}${o.sub ? `<small>${esc(o.sub)}</small>` : ''}</div>` /* a heading in a long list (the menu's kinds) */ : `<button data-id="${esc(o.id)}"${o.share ? ' data-share' : ''}${o.color ? ` style="--oc:${esc(hexOf(o.color))}"` : ''}${o.off ? ' disabled' : ''} class="${o.id === ui.sel || (ui.sels || []).includes(o.id) ? 'sel' : ''}">${esc(o.label)}${o.sub ? `<small>${esc(o.sub)}</small>` : ''}</button>`).join('')}</div>
      ${ui.sub ? `<div class="sub">${esc(ui.sub)}</div>` : ''}</div>`;
    if (y0) scr.querySelector('.sheet').scrollTop = y0;
    scr.querySelector('.opts').onclick = e => { const b = e.target.closest('button[data-id]'); if (!b || b.disabled) return; if (navigator.vibrate) navigator.vibrate(10); if (b.dataset.share != null) { invite(b); return; } if (!ui.keep) { scr.querySelectorAll('.opts button').forEach(x => x.classList.remove('sel')); b.classList.add('sel'); } ev('pick', { id: b.dataset.id, v: S.v }); };
  } else if (ui.kind === 'text') {
    scr.innerHTML = `<div class="sheet">${ui.title ? `<h2>${esc(ui.title)}</h2>` : ''}${pages(ui)}${ui.body ? `<div class="body">${esc(ui.body)}</div>` : ''}${ui.sub ? `<div class="sub">${esc(ui.sub)}</div>` : ''}</div>`;
  } else if (ui.kind === 'form') form(ui, scr);
  else scr.innerHTML = `<div class="sheet center"><h2>${esc(ui.title || 'Watch the big screen')}</h2>${ui.body ? `<div class="body">${esc(ui.body)}</div>` : ''}${ui.sub ? `<div class="sub">${esc(ui.sub)}</div>` : ''}</div>`;
}
// the strip the links sit in is as tall as they are (they wrap to two rows on a narrow phone)
function linkStrip() { const l = document.querySelector('#scr .opts.links'); if (l) $('scr').style.setProperty('--linksh', (l.offsetHeight + 12) + 'px'); }
addEventListener('resize', linkStrip);
// An option or link with share: true passes the room on instead of telling the host: the phone's own share sheet
// (a text, a group chat) with the join link, or the clipboard where there is no sheet. The friend who opens the link is in.
function joinLink() { const u = new URL(location.href); u.search = ''; u.hash = ''; u.searchParams.set('room', (net && net.code) || $('pjcode').value); for (const k of ['net', 'peerhost', 'peerport', 'turn']) if (QS.get(k)) u.searchParams.set(k, QS.get(k)); return u.toString(); }
async function invite(b) {
  const url = joinLink(), was = b.innerHTML, say = t => { b.textContent = t; setTimeout(() => { if (b.isConnected) b.innerHTML = was; }, 1800); };
  if (navigator.share) { try { await navigator.share({ title: CONFIG.title, text: `Join us on ${CONFIG.title}: room ${(net && net.code) || ''}`, url }); return; } catch (e) { if (e && e.name === 'AbortError') return; } } // (AbortError: they closed the sheet)
  try { await navigator.clipboard.writeText(url); say('LINK COPIED'); } catch { say(url.replace(/^https?:\/\//, '')); }
}
const label = b => { const o = typeof b === 'string' ? { label: b } : b || {}; return `<span>${esc(o.label)}${o.sub ? `<small>${esc(o.sub)}</small>` : ''}</span>`; };
const pages = ui => (ui.pages || []).map(p => `<div class="page"><b>${esc(p.head || '')}</b>${esc(p.text)}</div>`).join('');

// a floating stick: it centres wherever the thumb lands, so nobody has to look down
function zone(el, knob, out) {
  let id = null, ox = 0, oy = 0; const R = 54;
  el.addEventListener('pointerdown', e => {
    if (id != null) return; id = e.pointerId; try { el.setPointerCapture(id); } catch { } ox = e.clientX; oy = e.clientY; const r = el.getBoundingClientRect();
    knob.style.left = ox - r.left + 'px'; knob.style.top = oy - r.top + 'px'; knob.classList.add('on'); e.preventDefault();
  });
  el.addEventListener('pointermove', e => {
    if (e.pointerId !== id) return; let dx = (e.clientX - ox) / R, dy = (e.clientY - oy) / R; const m = Math.hypot(dx, dy);
    if (m > 1) { dx /= m; dy /= m; ox = e.clientX - dx * R; oy = e.clientY - dy * R; const r = el.getBoundingClientRect(); knob.style.left = ox - r.left + 'px'; knob.style.top = oy - r.top + 'px'; } // the stick follows a thumb that goes past its edge, so it never runs out of room
    const [x, y] = stick(dx, dy, 0.14, 1.15); out(x, -y); knob.firstChild.style.transform = `translate(${dx * 36}px,${dy * 36}px)`;
    if (performance.now() - lastSend >= 15 && sig() !== lastSent) send(); // with the touch itself, not with the next tick of the clock below
  });
  const up = e => { if (e.pointerId !== id) return; id = null; out(0, 0); knob.classList.remove('on'); knob.firstChild.style.transform = ''; knob.style.left = knob.style.top = ''; send(); };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('lostpointercapture', up);
}
// buttons: held state plus a press count each, so a quick tap is never lost between packets
function buttons(root) {
  root.addEventListener('pointerdown', e => {
    const b = e.target.closest('.bigb'); if (!b) return; e.preventDefault(); const i = +b.dataset.i;
    held.set(e.pointerId, i); b.classList.add('on'); S.c[i] = (S.c[i] + 1) & 255; send(); if (navigator.vibrate) navigator.vibrate(8);
  });
}
const release = e => { const i = held.get(e.pointerId); if (i == null) return; held.delete(e.pointerId); if (![...held.values()].includes(i)) document.querySelectorAll(`.bigb[data-i="${i}"]`).forEach(b => b.classList.remove('on')); send(); };
addEventListener('pointerup', release); addEventListener('pointercancel', release);

// a small form: rows that step through a list, colour dots, a name, and a button that says "done"
function form(ui, scr) {
  const V = S.form = { ...(ui.values || {}) }; let done = !!ui.done, t = 0;
  const push = now => { clearTimeout(t); t = setTimeout(() => ev('form', { values: V, done }), now ? 0 : 80); };
  const keep = () => { if (!(ui.rows || []).some(r => r.id === 'head')) return; body = { head: V.head | 0, arms: V.arms | 0, legs: V.legs | 0, ...(cleanFace(V.face) ? { face: V.face } : {}) }; save(); };
  if (body && !S.restored && (ui.rows || []).some(r => r.id === 'head')) { // the first body form since the page opened: last time's body
    S.restored = true; let changed = false;
    for (const r of ui.rows) { const k = r.id, v = body[k]; if (Number.isInteger(v) && v >= 0 && v < r.options.length && v !== V[k]) { V[k] = v; changed = true; } }
    if (cleanFace(body.face) && body.face !== V.face) { V.face = body.face; changed = true; }
    if (changed) { done = false; push(true); }
  }
  const paint = () => {
    scr.innerHTML = `<div class="sheet">${ui.title ? `<h2>${esc(ui.title)}</h2>` : ''}
      ${ui.name ? `<input id="fname" maxlength="10" placeholder="YOUR NAME" autocomplete="off" spellcheck="false" autocapitalize="characters" value="${esc(V.name || '')}">` : ''}
      ${(ui.rows || []).map(r => `<div class="frow" data-r="${esc(r.id)}"><span>${esc(r.label)}</span><button data-d="-1" aria-label="Previous">◀</button><b>${esc(r.options[V[r.id] | 0])}</b><button data-d="1" aria-label="Next">▶</button></div>`).join('')}
      ${ui.colors ? `<div class="fcols">${ui.colors.map((c, i) => `<button data-c="${i}" style="--oc:${esc(hexOf(c))}" class="${i === (V.color | 0) ? 'sel' : ''}"${(ui.taken || []).includes(i) && i !== (V.color | 0) ? ' disabled' : ''} aria-label="Color"></button>`).join('')}</div>` : ''}
      ${ui.draw ? `<button data-draw>${esc(ui.draw)}</button>` : ''}
      ${ui.random ? `<button data-rand>${esc(ui.random)}</button>` : ''}
      <button class="go${done ? ' done' : ''}" data-go>${esc(done ? (ui.submitted || 'READY!') : (ui.submit || 'DONE'))}</button>
      ${ui.sub ? `<div class="sub">${esc(ui.sub)}</div>` : ''}</div>`;
    const n = $('fname'); if (n) n.oninput = () => { V.name = n.value.toUpperCase().replace(/[^A-Z0-9 ]/g, '').slice(0, 10); me.name = V.name; save(); $('pname').textContent = V.name; push(); };
  };
  paint();
  const drawn = f => { // back from the plate: f is the drawing (null: BACK, nothing changes)
    if (f != null) { if (f) { V.face = f; V.head = ui.drawHead | 0; } else delete V.face; done = false; keep(); push(true); }
    paint();
  };
  scr.onclick = e => {
    if (S.pad && S.pad.open) return; // (the plate is up: its own buttons answer)
    const b = e.target.closest('button'); if (!b) return; if (navigator.vibrate) navigator.vibrate(8);
    const row = b.closest('.frow');
    if (row) { const r = ui.rows.find(x => x.id === row.dataset.r), n = r.options.length; V[r.id] = ((V[r.id] | 0) + +b.dataset.d + n) % n; row.querySelector('b').textContent = r.options[V[r.id]]; done = false; scr.querySelector('.go').className = 'go'; scr.querySelector('.go').textContent = ui.submit || 'DONE'; keep(); push(); }
    else if (b.dataset.c != null) { V.color = +b.dataset.c; done = false; setColor(ui.colors[V.color]); me.color = V.color; save(); paint(); push(); }
    else if (b.dataset.rand != null) { for (const r of ui.rows || []) { const n = r.options.length - (r.id === 'head' && ui.draw != null && !cleanFace(V.face) && (ui.drawHead | 0) === r.options.length - 1 ? 1 : 0); V[r.id] = Math.floor(Math.random() * n); } done = false; keep(); paint(); push(); } // (no drawing yet: the plate head is left out)
    else if (b.dataset.draw != null) { S.pad = null; facePad(V, scr, drawn); }
    else if (b.dataset.go != null) { done = !done; paint(); push(true); }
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
window.PAD = { S, send, held, get net() { return net; }, uid, joinLink, get zoomed() { return !!zoom && zoom.zoomed; } }; // for the headless test

// ----- keep the phone awake and full screen while it is a controller -----
let lock = null;
async function wake() { try { if ('wakeLock' in navigator && !lock) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } } catch { } }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && document.body.classList.contains('playing')) wake(); });
function fullscreen() { if (QS.get('nofs')) return; try { const el = document.documentElement, p = el.requestFullscreen ? el.requestFullscreen({ navigationUI: 'hide' }) : null; if (p && p.catch) p.catch(() => { }); } catch { } }
// the first touch anywhere keeps the screen on (browsers only allow that after a touch)
addEventListener('pointerdown', () => { wake(); }, { passive: true });
addEventListener('contextmenu', e => e.preventDefault());
// No zoom by accident: to the browser, mashing a button is a double tap and two thumbs moving apart are a pinch (see
// kit/nozoom.js). If the page is zoomed anyway it says so, and a tap on that bar opens the page afresh, the one thing that
// always resets the zoom (a plain reload brings the zoom back). The phone comes back as the same player: same browser id.
const zoom = noZoom({ surface: '.zone, .bigb, .dcan', reset: () => { const u = new URL(location.href), code = (net && net.code) || $('pjcode').value; if (code) u.searchParams.set('room', code); u.searchParams.set('z', Date.now().toString(36)); location.replace(u.href); } });
// from the QR code the room is in the address: join straight away
if (QS.get('room')) join();
