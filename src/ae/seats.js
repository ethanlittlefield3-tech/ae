// ---------- seats: who is playing. One seat per phone, kept by the phone's own id so a dropped phone gets its seat back ----------
// The TV is not a player. Up to 7 phones sit down; each seat has a name, a body (head, arms, legs, colour) and a sip count.
// A seat is steered by a phone (kit/couch.js), by the TV's keyboard (press K: for trying things without a phone),
// or by a bot (press B: a dummy that wanders and mashes its button, for trying a game alone).
//   seats.ctl(seat)            { x, y, down(i), pressed(i) }   the same for a phone, the keyboard and a bot
//   seats.screen(seat, ui)     what that player's phone shows (see kit/couch.js for the screens)
//   seats.on('join' | 'back' | 'gone' | 'pick' | 'form', fn)     back: (seat, wasOn) its phone joined again
import { COLORS, HEADS, ARMS, LEGS, randomSpec, cleanSpec } from './chars.js';

const NAMES = ['MOOSE', 'PICKLE', 'GRAVY', 'BISCUIT', 'NOODLE', 'TURBO', 'WAFFLE', 'GOOSE', 'SPUD'];
const ZERO = { x: 0, y: 0, down: () => false, pressed: () => false };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export function createSeats({ net, couch, max = 7, canFree = () => false, staleMs = 45000, graceMs = 4000 }) {
  const list = [], handlers = {}, keys = new Set(), taps = new Set();
  const emit = (ev, ...a) => { for (const f of handlers[ev] || []) f(...a); };
  const freeColor = () => { const used = new Set(list.map(s => s.spec.color)); const i = COLORS.findIndex((_, i) => !used.has(i)); return i < 0 ? Math.floor(Math.random() * COLORS.length) : i; };
  const cleanName = (n, fallback) => (String(n || '').toUpperCase().replace(/[^A-Z0-9 ]/g, '').trim().slice(0, 10)) || fallback;
  function sit(uid, id, name, extra = {}) {
    if (list.length >= max) return null;
    const fallback = NAMES.find(n => !list.some(s => s.name === n)) || 'P' + (list.length + 1);
    const s = { uid, id, name: cleanName(name, fallback), spec: randomSpec(freeColor()), ready: false, on: true, sips: 0, given: 0, wins: 0, idx: list.length, ui: null, _b: [0, 0], _p: [0, 0], ...extra };
    list.push(s); emit('join', s); return s;
  }
  const S = {
    list, max,
    on(ev, fn) { (handlers[ev] ||= []).push(fn); return S; },
    byUid: uid => list.find(s => s.uid === uid) || null,
    byId: id => list.find(s => s.id === id && s.on) || null,
    get captain() { return list.find(s => s.on && !s.bot) || list[0] || null; },
    color: s => COLORS[s.spec.color],
    remove(s) { const i = list.indexOf(s); if (i < 0) return; list.splice(i, 1); list.forEach((x, k) => x.idx = k); emit('removed', s); },
    setBody(s, v) { s.spec = cleanSpec({ ...s.spec, ...v }); if (v.name != null) s.name = cleanName(v.name, s.name); },
    // ----- what a player is holding down, whatever they hold it on -----
    ctl(s) { return s && s._ctl || ZERO; },
    screen(s, ui) { if (!s) return; s.ui = ui; if (s.kb) paintKb(); else if (s.bot) botSees(s); else couch.screen(s.id, ui); },
    status(s, st) { if (s && !s.kb && !s.bot) { s.st = st; couch.status(s.id, st); } }, // (kept, so a phone that joins again gets its top bar back)
    vibrate(s, ms) { if (s && !s.kb && !s.bot) couch.vibrate(s.id, ms); },
    // The night's seats from before the TV's page was reloaded (game.js keeps them). A phone's seat is held empty for
    // `hold` ms: its phone finds the room again by itself and sits back down in it ('back'). Call it before anyone can join.
    restore(rows, hold = 90000) {
      const now = performance.now(), num = v => Math.max(0, Math.min(9999, v | 0));
      for (const r of rows) {
        if (!r || typeof r.uid !== 'string' || !r.uid || list.length >= max || S.byUid(r.uid)) continue;
        const kind = r.kb ? { id: 'kb', kb: true } : r.bot ? { id: 'bot' + list.filter(s => s.bot).length, bot: true, _t: 0, _x: 0, _y: 0 } : { id: '', on: false, goneAt: now, hold: now + hold };
        list.push({ uid: r.uid.slice(0, 24), name: cleanName(r.name, 'P' + (list.length + 1)), spec: cleanSpec({ ...randomSpec(freeColor()), ...(r.spec && typeof r.spec === 'object' ? r.spec : {}) }), ready: !!r.ready, on: true, sips: num(r.sips), given: num(r.given), wins: num(r.wins), idx: list.length, ui: null, _b: [0, 0], _p: [0, 0], ...kind });
      }
    },
    addBot() { const n = list.filter(s => s.bot).length; const s = sit('bot' + Date.now() + n, 'bot' + n, 'BOT ' + (n + 1), { bot: true, ready: true, _t: 0, _x: 0, _y: 0 }); return s; },
    addKeyboard() { if (S.byUid('kb')) return null; return sit('kb', 'kb', 'KEYS', { kb: true }); },
    update(dt) {
      for (const s of list) {
        if (s.kb) {
          const k = c => keys.has(c) ? 1 : 0, b = [k('Space'), k('KeyE') | k('ShiftLeft')];
          const kx = Math.max(-1, Math.min(1, k('KeyD') + k('ArrowRight') - k('KeyA') - k('ArrowLeft'))), ky = Math.max(-1, Math.min(1, k('KeyW') + k('ArrowUp') - k('KeyS') - k('ArrowDown'))), kl = Math.max(1, Math.hypot(kx, ky));
          s._ctl = mk(kx / kl, ky / kl, b, [b[0] && !s._b[0] || taps.has('Space'), b[1] && !s._b[1] || taps.has('KeyE') || taps.has('ShiftLeft')]); s._b = b;
        } else if (s.bot) {
          s._t -= dt; const press = [false, false];
          if (s._t <= 0) { s._t = 0.35 + Math.random() * 0.7; const a = Math.random() * 6.283; s._x = Math.cos(a); s._y = Math.sin(a); press[0] = Math.random() < 0.6; }
          s._ctl = mk(s._x, s._y, [0, 0], press);
        } else {
          const p = s.on ? couch.pad(s.id) : null;
          s._ctl = p ? { x: p.move.x, y: p.move.y, ax: p.aim.x, ay: p.aim.y, down: p.down, pressed: p.pressed } : ZERO;
        }
        if (s._ctl !== ZERO) feel(s, dt);
      }
      taps.clear();
      if (waiting.size && (askT -= dt) <= 0) { askT = 1; if (list.length < max || canFree()) for (const id of [...waiting]) { if (net.players.has(id)) seat(id); else waiting.delete(id); } }
    },
  };
  // ----- the shared stick feel, for every game: a round dead zone, finer control near the middle, and a short glide
  // (about 50 ms on a phone, a little longer on keys) so steps from the network or from on/off keys turn into smooth moves.
  // Games read x and y; rx and ry are the raw stick. A phone's stick already has its dead zone and curve (pad.js), so
  // here it only glides: twice over, half tilt walked at a fifth of full speed and the middle quarter of the pad did nothing.
  const DEAD = 0.12;
  function feel(s, dt) {
    const c = s._ctl, rx = c.x, ry = c.y, m = Math.min(1, Math.hypot(rx, ry)), phone = !s.kb && !s.bot;
    let tx = 0, ty = 0; if (phone) { const h = Math.hypot(rx, ry), k = h > 1 ? 1 / h : 1; tx = rx * k; ty = ry * k; } else if (m > DEAD) { const k = Math.pow((m - DEAD) / (1 - DEAD), 1.25) / m; tx = rx * k; ty = ry * k; }
    const rate = s.kb ? 12 : 20, a = Math.min(1, dt * rate); s._sx = (s._sx || 0) + (tx - (s._sx || 0)) * a; s._sy = (s._sy || 0) + (ty - (s._sy || 0)) * a;
    if (Math.abs(s._sx) < 0.01 && !tx) s._sx = 0; if (Math.abs(s._sy) < 0.01 && !ty) s._sy = 0;
    s._ctl = { ...c, x: s._sx, y: s._sy, rx, ry };
  }
  const mk = (x, y, b, p) => ({ x: Math.max(-1, Math.min(1, x)), y: Math.max(-1, Math.min(1, y)), down: i => !!b[i], pressed: i => !!p[i] });

  // ----- phones -----
  // A phone that found no seat (FULL HOUSE) stays in the room, and is asked again about once a second while a seat can be had:
  // it was told once, when it joined, and sat on that screen for the rest of the night, also after a bot's seat came free.
  const waiting = new Set(); let askT = 0;
  const seat = id => {
    const pl = net.players.get(id) || {}, uid = pl.uid || id, old = S.byUid(uid), told = waiting.delete(id);
    if (old) { const wasOn = old.on; clearTimeout(old._goneT); old.id = id; old.on = true; old.hold = 0; if (old.ui) couch.screen(id, old.ui); couch.status(id, { ...(old.st || {}), name: old.name, color: COLORS[old.spec.color] }); emit('back', old, wasOn); return; } // wasOn: its page came again before the old one was missed
    let s = sit(uid, id, pl.name === 'Player' ? '' : pl.name);
    if (!s && canFree()) { // a full house between games: a real phone takes a bot's seat, or the seat of a phone that has been asleep a while
      const now = performance.now(), out = list.find(x => x.bot) || list.filter(x => !x.on && !x.kb && !x.bot && now - (x.goneAt || now) > staleMs).sort((a, b) => a.goneAt - b.goneAt)[0];
      if (out) { S.remove(out); s = sit(uid, id, pl.name === 'Player' ? '' : pl.name); }
    }
    if (!s) { waiting.add(id); if (!told) couch.screen(id, { kind: 'wait', title: 'FULL HOUSE', body: 'Seven is the limit. Fight someone for their phone.' }); }
  };
  couch.on('join', seat);
  // A phone whose page was reloaded, or that hung up on a link it took for dead, is back within a second or two. Nobody
  // needs to hear it was gone (the TV would call out a drop, the pick would pass to somebody else): the seat waits graceMs
  // (4 s) first, steering nothing. A phone that said nothing for 15 s has had its wait already.
  couch.on('leave', (id, why) => {
    waiting.delete(id); const s = list.find(s => s.id === id && !s.kb && !s.bot); if (!s) return;
    const gone = () => { if (s.id === id && s.on && list.includes(s)) { s.on = false; s.goneAt = performance.now(); emit('gone', s); } };
    clearTimeout(s._goneT); if (why === 'silent' || why === 'kicked' || graceMs <= 0) gone(); else s._goneT = setTimeout(gone, graceMs);
  });
  couch.on('pick', (id, opt, v) => { const s = S.byId(id), p = couch.pad(id); if (!s || (v != null && p && p._v !== v)) return; emit('pick', s, String(opt)); });
  couch.on('form', (id, values, done) => { const s = S.byId(id); if (s) emit('form', s, values || {}, !!done); });

  // ----- a bot answers its "phone" by itself: any choice after a moment, and READY at once -----
  function botSees(s) {
    clearTimeout(s._pick); const ui = s.ui; if (!ui || ui.kind !== 'pick') return;
    const opts = (ui.options || []).filter(o => !o.off && !String(o.id).startsWith('_')); if (!opts.length) return;
    s._pick = setTimeout(() => { if (s.ui === ui && list.includes(s)) emit('pick', s, String(opts[Math.floor(Math.random() * opts.length)].id)); }, 900 + Math.random() * 1600);
  }

  // ----- the TV's keyboard as a seat -----
  const kbEl = document.createElement('div'); kbEl.id = 'ae-kb'; kbEl.className = 'hide'; document.body.appendChild(kbEl);
  function paintKb() {
    const s = S.byUid('kb'); if (!s) { kbEl.classList.add('hide'); return; } kbEl.classList.remove('hide');
    const ui = s.ui || { kind: 'wait' }; let h = `<h4>${esc(s.name)} · KEYBOARD SEAT</h4>`;
    if (ui.title) h += `<p><b>${esc(ui.title)}</b></p>`;
    for (const p of ui.pages || []) h += `<div class="pg">${esc(p.text)}</div>`;
    if (ui.body) h += `<p>${esc(ui.body)}</p>`;
    if (ui.kind === 'pick') h += (ui.options || []).map((o, i) => `<p style="${o.off ? 'opacity:.4' : ''}"><kbd>${i + 1}</kbd>${esc(o.label)}${o.id === ui.sel ? ' ◀' : ''}</p>`).join('');
    else if (ui.kind === 'form') h += `<p><kbd>1</kbd><kbd>2</kbd>head: ${esc(HEADS[s.spec.head].name)}</p><p><kbd>3</kbd><kbd>4</kbd>arms: ${esc(ARMS[s.spec.arms].name)}</p><p><kbd>5</kbd><kbd>6</kbd>legs: ${esc(LEGS[s.spec.legs].name)}</p><p><kbd>7</kbd>colour <kbd>R</kbd>random <kbd>Enter</kbd>${s.ready ? 'not ready' : 'READY'}</p>`;
    else if (ui.kind === 'stick' || ui.kind === 'two') h += `<p><kbd>WASD</kbd>move ${(ui.buttons || []).map((b, i) => `<kbd>${i ? 'E' : 'Space'}</kbd>${esc(typeof b === 'string' ? b : b.label)}`).join(' ')}</p>`;
    else if (ui.kind === 'one') h += `<p><kbd>Space</kbd>${esc(typeof ui.label === 'object' ? ui.label.label : ui.label || 'GO')}</p>`;
    if (ui.links) h += `<p>${ui.links.map((o, i) => `<kbd>${i + 1}</kbd>${esc(o.label)}`).join(' ')}</p>`;
    kbEl.innerHTML = h;
  }
  addEventListener('keydown', e => {
    if (e.repeat || e.target.tagName === 'INPUT') return; keys.add(e.code); taps.add(e.code);
    const s = S.byUid('kb'); if (!s) return; const ui = s.ui || {};
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    const d = /^Digit([1-9])$/.exec(e.code);
    if (ui.kind === 'pick' && d) { const o = (ui.options || [])[+d[1] - 1]; if (o && !o.off) emit('pick', s, String(o.id)); }
    else if (ui.links && d) { const o = ui.links[+d[1] - 1]; if (o) emit('pick', s, String(o.id)); }
    else if (ui.kind === 'form') {
      const v = { ...s.spec, name: s.name }; let done = s.ready, hit = true;
      if (d) { const n = +d[1]; if (n <= 6) { const k = ['head', 'arms', 'legs'][(n - 1) >> 1], len = [HEADS, ARMS, LEGS][(n - 1) >> 1].length; v[k] = (v[k] + (n % 2 ? -1 : 1) + len) % len; done = false; } else if (n === 7) { v.color = (v.color + 1) % COLORS.length; done = false; } else hit = false; }
      else if (e.code === 'KeyR') { Object.assign(v, randomSpec(v.color)); done = false; }
      else if (e.code === 'Enter') done = !done; else hit = false;
      if (hit) { emit('form', s, v, done); paintKb(); }
    }
  });
  addEventListener('keyup', e => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());
  S.paintKb = paintKb;
  return S;
}
