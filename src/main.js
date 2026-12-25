// ---------- boot: the studio splash, then AE on the TV. The TV hosts the room; the phones are the players (pad.html) ----------
import { CONFIG, QS, TEST } from './kit/config.js';
import { Net } from './kit/net.js';
import { createRenderer, createQuality, statsMeter } from './kit/quality.js';
import { createCouch } from './kit/couch.js';
import { splash } from './kit/splash.js';
import { setVolume, sfx, libSound } from './kit/audio.js';
import { noZoom } from './kit/nozoom.js';
import { createSight } from './ae/sight.js';
import { createGame } from './game.js';

const canvas = document.getElementById('cv');
const renderer = createRenderer(canvas);
let game = null;
const quality = createQuality(renderer, { onChange: (...a) => game && game.onQuality(...a) });
const net = new Net();
const couch = createCouch({ net });
const stats = statsMeter(renderer, quality);
setVolume(QS.get('mute') ? 0 : 0.8);
if (!TEST) for (const [n, f] of [['click', 'click_002'], ['back', 'back_001'], ['ding', 'confirmation_002'], ['buzz', 'error_004']]) libSound(n, `kenney-interface/${f}.ogg`).catch(() => { });
// A phone or tablet as the big screen (its picture sent on to the TV): with the ring switch on silent, which is how most
// phones live, Safari plays no web audio at all. Calling this a sound track lets it be heard (iOS 17 and later; no other
// browser has the setting). Only the big screen: the phones in people's hands make no sound.
try { if (navigator.audioSession && matchMedia('(pointer: coarse)').matches) navigator.audioSession.type = 'playback'; } catch (e) { }
let muted = !!QS.get('mute'); addEventListener('keydown', e => { if (e.code === 'KeyM' && e.target.tagName !== 'INPUT') { muted = !muted; setVolume(muted ? 0 : 0.8); } });

// The mouse pointer leaves the picture when the mouse rests: it sat in the middle of the game all night, on the TV and in
// every screen share.
// (a browser also sends a made-up move when the page changes under a pointer at rest: only a move to a new place counts)
{ let rest = 0, mx = -1, my = -1; const stir = () => { document.body.classList.remove('nomouse'); clearTimeout(rest); rest = setTimeout(() => document.body.classList.add('nomouse'), 3000); }; addEventListener('mousemove', e => { if (e.screenX === mx && e.screenY === my) return; mx = e.screenX; my = e.screenY; stir(); }, { passive: true }); stir(); }

// A touch screen as the big screen (a tablet on the table, a phone sending its picture to the TV): no zoom by accident
// there either, and a way back if it is zoomed anyway (see kit/nozoom.js).
noZoom();

// The menus are drawn for a 16:9 screen, with sizes that follow the width. A window that is wider than that for its
// height (a browser window that is not full screen, a phone on its side, an ultrawide monitor) gets them at the size a
// 16:9 screen of its height would: see body.wide in ae.css. Games draw their own HUDs and are left alone.
const fit = () => {
  const w = innerWidth, h = innerHeight, k = Math.min(1, (h * 16 / 9) / w);
  document.documentElement.style.setProperty('--fit', k.toFixed(4)); document.body.classList.toggle('wide', k < 0.995);
  quality.fit(); renderer.setSize(w, h, false); game && game.resize(w, h);
};
addEventListener('resize', fit);

// Keep the TV awake. Nobody touches its keyboard all night, and a laptop that dims and then sleeps takes every phone
// down with it. Browsers drop the lock when the page is hidden, so it is asked for again each time the page is back.
let lock = null, asking = false;
async function awake() {
  if (lock || asking || !('wakeLock' in navigator) || document.visibilityState !== 'visible') return; asking = true;
  try { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } catch (e) { }
  asking = false;
}
awake(); document.addEventListener('visibilitychange', awake); for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, awake, { passive: true }); // (some browsers only allow it after a touch or a key)

(async () => {
  // the name tags are drawn on a canvas: the font has to be in before the first one is made
  const font = document.fonts && document.fonts.load ? document.fonts.load('800 38px Oxanium').catch(() => { }) : null;
  // The room starts to open here, while the splash plays, and nothing waits for it: with the join service slow or out
  // of reach the line-up still comes up and says so, where the TV used to stay black. (The game is made in the same
  // breath, so it hears every phone: one that was waiting for a reloaded TV can sit down the moment the room is open.)
  const opened = net.hostRoom({ name: 'TV', color: CONFIG.colors[0] }).catch(e => console.warn('[ae] no room yet', e)); // it keeps trying: see kit/net.js
  game = createGame({ renderer, net, couch, quality });
  game.onQuality(quality.level, quality.L(), true); fit();
  await Promise.all([splash(), font]);
  if (!net.brokerUp) await Promise.race([opened, new Promise(r => setTimeout(r, 1500))]); // most rooms are open by now: give a slow one a moment, so the code is there when the line-up appears
  game.start();
  window.AE = game; window.KIT = { net, couch, quality, renderer, CONFIG, get awake() { return !!lock; } }; // for the console and the headless tests
  // One frame draws once, but the world may take several steps to catch up after a slow frame (a TV browser hiccup
  // must not turn into slow motion). A step is never longer than 1/30 s, and never more than 5 a frame.
  const STEP = 1 / 30; let last = performance.now(), drawn = 0;
  const frame = now => {
    requestAnimationFrame(frame); drawn++;
    let dt = Math.min(0.17, (now - last) / 1000); last = now; const real = dt;
    quality.tick(real, game.state === 'game' && !game.asking && !game.brief); // before the frame is drawn: a change of picture size clears the canvas
    couch.update(dt);
    if (dt <= STEP * 1.5) game.frame(dt, true);
    else { let n = Math.min(5, Math.ceil(dt / STEP)); const d = dt / n; while (n-- > 0) { game.frame(d, n === 0); couch.clearEdges(); } } // a tap is one press, not one per step
    stats(real);
  };
  requestAnimationFrame(frame);
  // A hidden tab gets no animation frames, and a window that is covered or minimised may get none either without being
  // called hidden. The night goes on by the clock then (phones still join, pick and hand out sips), but a game that is
  // running waits for the picture: see setDark in game.js. "No picture" is a hidden page, or three seconds of this
  // clock ticking with no frame in between (ae/sight.js: a busy TV does not tick either, so a hitch is not mistaken
  // for it). A browser slows a hidden page's clock down to one tick a second: the steps are made up from the time that
  // really passed (the menus and the drinks card used to run at a tenth of their speed behind another tab).
  const sight = createSight();
  const blind = () => document.hidden || sight.dark;
  setInterval(() => {
    const idle = sight.tick(drawn, performance.now());
    game.setDark(blind());
    if (!blind() || !idle) return; // (while frames are still drawn, the picture's own loop above steps the night)
    const now = performance.now(), dt = Math.min(2.5, Math.max(0, (now - last) / 1000)); last = now; couch.update(dt); // (2.5 s: the first slowed tick after the last frame can be two seconds late; a TV that slept an hour does not replay the hour)
    for (let n = Math.max(1, Math.round(dt / STEP)); n-- > 0;) { game.frame(STEP, false); couch.clearEdges(); }
  }, 100);
  document.addEventListener('visibilitychange', () => { sight.reset(); game.setDark(blind()); }); // the phones hear at once, not at the slowed clock's next tick
})();
