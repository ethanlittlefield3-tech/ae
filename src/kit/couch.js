// ---------- couch: phones as controllers for a game on a TV or laptop ----------
// The TV (or laptop) hosts the room and shows a QR code. A phone scans it, opens pad.html and joins the room as a
// player with pad: true. The phone runs no game: it sends its sticks and buttons the moment they change, and the host
// moves that player in its own world, like any other thing it simulates.
//
//   const couch = createCouch({ net });                     // on the host
//   every frame, after input.update(dt): couch.update(dt)
//   const p = couch.pad(id)       // null unless that player is a phone
//   p.move.x / p.move.y (-1..1, y forward), p.aim.x / p.aim.y (the second stick), p.down(0), p.pressed(0), p.released(0)
//   couch.status(id, { msg: 'Score 3', hp: 0.6, color })   // the phone's top bar; sent at most 5 times a second
//   couch.vibrate(id, 40)                                   // buzz the phone (Android; iPhone browsers can't)
//
// The host chooses what each phone shows, one screen at a time:
//   couch.screen(id, { kind: 'stick', buttons: ['JUMP'] })              // left half a stick, right half one big button (or two)
//   couch.screen(id, { kind: 'two' })                                   // two sticks: move and aim
//   couch.screen(id, { kind: 'one', label: 'THROW' })                   // one button, the whole screen
//   couch.screen(id, { kind: 'pick', title, body, options: [{ id, label, sub, color }] })   // big private choices
//   couch.screen(id, { kind: 'text', title, body })                     // something to read out loud
//   couch.screen(id, { kind: 'form', title, rows: [{ id, label, options: [..] }], colors: [..], name: true, submit: 'READY', values })
//   couch.on('pick', (id, optionId) => ...)   couch.on('form', (id, values, submitted) => ...)
//   an option, or a link of a stick screen ({ kind: 'stick', links: [{ id, label }] }), with share: true is not sent to the
//   host: the phone opens its share sheet with the room's join link (or copies it), so anyone in the room can bring a friend in.
//   With app: true it opens how to put the controller on the phone's Home Screen (a page already running from there drops it).
// A screen stays until the next one. A phone that joins again is sent its last screen.
//   couch.hold('The TV is paused…')   // the big screen is not showing: every phone says so over its buttons, also one
//   that joins meanwhile, until couch.hold('')
// A phone that stops talking (asleep, out of wifi) reads as sticks at rest and no button held, at once.
import { CONFIG } from './config.js';

const clamp = v => Math.max(-1, Math.min(1, +v || 0));
const STALE = 1000; // ms. A phone repeats where its sticks are at least 4 times a second, so a whole second of nothing is no hiccup of the wifi: it is asleep or out of reach
const EAR = 250;    // ms. The most one look at the pads counts towards that second: see update()

export function createCouch({ net, lookSpeed = 2.6 } = {}) {
  const pads = new Map(), handlers = {}; let held = '', at = 0;
  const emit = (ev, ...a) => { for (const f of handlers[ev] || []) f(...a); };

  function make(id) {
    const P = {
      id, move: { x: 0, y: 0 }, aim: { x: 0, y: 0 }, look: { x: 0, y: 0 }, seen: 0, quiet: 0,
      _b: 0, _prev: 0, _taps: 0, _press: 0, _rel: 0, _cnt: [], _status: '', _sentAt: 0, _ui: null, _v: 0,
      down: i => !!(P._b & (1 << i)), pressed: i => !!(P._press & (1 << i)), released: i => !!(P._rel & (1 << i)),
    };
    pads.set(id, P); return P;
  }
  const C = {
    pads,
    on(ev, fn) { (handlers[ev] ||= []).push(fn); return C; },
    pad: id => pads.get(id) || null,
    isPad: id => !!(net.players.get(id) || {}).pad,
    link: () => net.padLink(),
    // what the phone shows. The same screen sent twice is sent once.
    screen(id, ui) {
      const P = pads.get(id); if (!P) return; const j = JSON.stringify(ui);
      if (j === P._uij) return; P._uij = j; P._ui = ui; P._v++;
      net.sendTo(id, { t: 'padui', v: P._v, ui, title: CONFIG.title });
    },
    status(id, s) {
      const P = pads.get(id); if (!P) return; const j = JSON.stringify(s);
      if (j === P._status) return; P._status = j; P._dirty = s;
    },
    hold(text) { text = String(text || ''); if (text === held) return; held = text; for (const P of pads.values()) net.sendTo(P.id, { t: 'padfb', hold: held }); },
    get held() { return held; },
    vibrate(id, ms = 40) { if (pads.has(id)) net.sendTo(id, { t: 'padfb', vib: Math.min(400, ms | 0) }); },
    // a press or release counts once: call this after the first world step of a frame that is run in several steps
    clearEdges() { for (const P of pads.values()) { P._press = 0; P._rel = 0; } },
    update(dt) {
      const now = performance.now(), was = at || now; at = now;
      for (const P of pads.values()) {
        // A phone that went quiet lets go of everything: its last stick kept steering for 15 s, until the host gave up on it.
        // Quiet is counted only while this page was listening: the time since the last look or the phone's last word,
        // and never more than EAR for one look. When the page itself is held up for a second (a game being built, a slow
        // frame, a hidden window's slow clock) the phones' words are queued up behind it, not missing: counted as
        // silence, a button a thumb was holding let go and pressed again by itself.
        if (P.seen && (P.quiet += Math.min(EAR, now - Math.max(was, P.seen))) > STALE && (P._b || P.move.x || P.move.y || P.aim.x || P.aim.y)) { P.move.x = P.move.y = P.aim.x = P.aim.y = 0; P._b = 0; }
        P._press = ((P._b | P._taps) & ~P._prev) | P._taps; P._rel = P._prev & ~P._b; P._prev = P._b; P._taps = 0;
        P.look.x = P.aim.x * lookSpeed * dt; P.look.y = -P.aim.y * lookSpeed * 0.7 * dt;
        if (P._dirty && now - P._sentAt > 200) { net.sendTo(P.id, { t: 'padfb', ...P._dirty }); P._dirty = null; P._sentAt = now; }
      }
    },
  };
  net.on('join', id => { if (net.host && C.isPad(id)) { if (!pads.has(id)) make(id); emit('join', id); } });
  net.on('leave', (id, why) => { if (pads.delete(id)) emit('leave', id, why); });
  net.on('swap', old => { pads.delete(old); }); // the same phone's new page took over: its 'join' follows, and the game keeps the player by its own id
  net.on('msg', (from, m) => {
    if (!net.host || !m || (m.t !== 'pad' && m.t !== 'padev')) return;
    const P = pads.get(from) || (C.isPad(from) ? make(from) : null); if (!P) return;
    if (m.t === 'padev') {
      if (m.e === 'hello') { if (P._ui) net.sendTo(from, { t: 'padui', v: P._v, ui: P._ui, title: CONFIG.title }); if (held) net.sendTo(from, { t: 'padfb', hold: held }); } // the phone's page is ready: send its screen (again), and that the big screen is not showing
      else if (m.e === 'pick') emit('pick', from, m.id, m.v);
      else if (m.e === 'form') emit('form', from, m.values || {}, !!m.done);
      return;
    }
    P.move.x = clamp(m.x); P.move.y = clamp(m.y); P.aim.x = clamp(m.lx); P.aim.y = clamp(m.ly); P._b = m.b | 0; P.seen = performance.now(); P.quiet = 0;
    // each button also sends how many times it was pressed, so a tap shorter than one packet still counts
    if (Array.isArray(m.c)) m.c.forEach((n, i) => { const was = P._cnt[i]; if (was != null && n !== was) P._taps |= 1 << i; P._cnt[i] = n; });
  });
  return C;
}
