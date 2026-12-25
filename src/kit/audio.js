// ---------- audio: one master volume, synthesized UI and hit sounds, and sound files from assets/ ----------
//   sfx('click') · sfx('thud', 0.6) · await loadSound('hit', 'assets/audio/hit.ogg'); sfx('hit')
// The browser only allows sound after the first click, tap, key or button press; the kit unlocks it then.
import { CONFIG } from './config.js';
const A = { ctx: null, master: null, vol: 0.8, buf: new Map() };
function ctx() {
  if (!live) return null;
  if (!A.ctx) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return null; A.ctx = new C(); A.master = A.ctx.createGain(); A.master.gain.value = A.vol; A.master.connect(A.ctx.destination); }
  if (A.ctx.state === 'suspended') A.ctx.resume(); return A.ctx;
}
// sounds wait for the first gesture before decoding, so the page never makes an audio context the browser refuses
let unlock; const unlocked = new Promise(r => unlock = r);
let live = false; // true once the page has been touched: before that a browser refuses an audio context, so nothing asks for one
for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => { live = true; ctx(); unlock(); }, { once: true });
export function setVolume(v) { A.vol = v; if (A.master) A.master.gain.value = v; }
// a Kenney interface sound from the library: await libSound('click', 'kenney-interface/click_001.ogg')
export const libSound = (name, path) => loadSound(name, CONFIG.library + 'audio/' + path);
// One decoded copy a file, whatever names ask for it: the games share files under names of their own, and a game played again decodes nothing.
const SND = new Map();
export async function loadSound(name, url) {
  let p = SND.get(url);
  if (!p) { const b0 = fetch(url).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); }); p = (async () => { await unlocked; const c = ctx(); if (!c) return null; return c.decodeAudioData(await b0); })(); SND.set(url, p); p.catch(() => { if (SND.get(url) === p) SND.delete(url); }); b0.catch(() => { }); }
  const buf = await p; if (buf) A.buf.set(name, buf);
}
// small synthesized sounds so a new game makes noise before it has any sound files
const SYN = {
  click: [['square', 660, 990, 0.05, 0.15]],
  back: [['square', 520, 330, 0.06, 0.12]],
  thud: [['sine', 140, 50, 0.18, 0.7], ['triangle', 90, 40, 0.12, 0.3]],
  ding: [['sine', 880, 880, 0.25, 0.3], ['sine', 1320, 1320, 0.2, 0.15]],
  buzz: [['sawtooth', 160, 120, 0.25, 0.2]],
};
export function sfx(name, gain = 1, rate = 1) {
  const c = ctx(); if (!c || !A.vol) return; const t = c.currentTime;
  if (A.buf.has(name)) { const s = c.createBufferSource(), g = c.createGain(); s.buffer = A.buf.get(name); s.playbackRate.value = rate; g.gain.value = gain; s.connect(g).connect(A.master); s.start(); return; }
  for (const [type, f0, f1, dur, vol] of SYN[name] || []) {
    const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0 * rate, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1 * rate), t + dur);
    g.gain.setValueAtTime(vol * gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g).connect(A.master); o.start(t); o.stop(t + dur + 0.02);
  }
}

// ---------- music: one looping track at a time, with a short fade between tracks ----------
//   music('assets/library/audio/music/menu.ogg', 0.5) · music(null) stops it. A track's file is fetched once and kept.
// Its sound, unpacked, is ten times the size of the file, so only the last few tracks keep theirs (KEEP): a night that
// played every game held a quarter of a gigabyte of music. One that comes round again is unpacked again, off the page's thread.
const MUS = { url: null, node: null, gain: null, raw: new Map(), dec: new Map(), want: null, KEEP: 4 };
export async function music(url, vol = 0.5) {
  MUS.want = url; if (url === MUS.url) { if (MUS.gain) MUS.gain.gain.value = vol; return; }
  const stop = () => { const c = A.ctx; if (MUS.node && c) { const g = MUS.gain, n = MUS.node; g.gain.setTargetAtTime(0, c.currentTime, 0.15); setTimeout(() => { try { n.stop(); } catch (e) { } }, 700); } MUS.node = MUS.gain = null; MUS.url = null; };
  if (!url) { stop(); return; }
  try {
    if (!MUS.raw.has(url)) MUS.raw.set(url, fetch(url).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); }));
    let raw; try { raw = await MUS.raw.get(url); } catch (e) { MUS.raw.delete(url); throw e; } // (a file that did not come is asked for again next time, not silent for the rest of the night)
    await unlocked; const c = ctx(); if (!c) return;
    // Every call made before the page was first touched wakes here at once: only the track still wanted is decoded, and once.
    if (MUS.want !== url) return;
    let dec = MUS.dec.get(url); if (dec) MUS.dec.delete(url); else { const d = dec = c.decodeAudioData(raw.slice(0)); d.catch(() => { if (MUS.dec.get(url) === d) MUS.dec.delete(url); }); }
    MUS.dec.set(url, dec); const buf = await dec; for (const k of MUS.dec.keys()) if (MUS.dec.size > MUS.KEEP && k !== url && k !== MUS.url) MUS.dec.delete(k); // newest last; the oldest go first
    if (MUS.want !== url) return; if (MUS.url === url) { if (MUS.gain) MUS.gain.gain.value = vol; return; } stop();
    const n = c.createBufferSource(), g = c.createGain(); n.buffer = buf; n.loop = true; g.gain.value = 0; g.gain.setTargetAtTime(vol, c.currentTime, 0.3); n.connect(g).connect(A.master); n.start();
    MUS.node = n; MUS.gain = g; MUS.url = url;
  } catch (e) { console.warn('[audio] music', url, e); }
}
// a tone or a burst of noise made on the spot: tone({ type: 'square', f0: 700, f1: 500, dur: 0.3, vol: 0.2 }) · noise({ dur: 0.2, vol: 0.3, f: 800 })
export function tone({ type = 'sine', f0 = 440, f1 = f0, dur = 0.2, vol = 0.2, at = 0 } = {}) {
  const c = ctx(); if (!c || !A.vol) return; const t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g).connect(A.master); o.start(t); o.stop(t + dur + 0.02);
}
export function noise({ dur = 0.2, vol = 0.3, f = 1200, at = 0 } = {}) {
  const c = ctx(); if (!c || !A.vol) return; const t = c.currentTime + at, n = Math.floor(c.sampleRate * dur), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = c.createBufferSource(), g = c.createGain(), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = f; s.buffer = b; g.gain.value = vol; s.connect(lp).connect(g).connect(A.master); s.start(t);
}
export const hasSound = name => A.buf.has(name);
