// ---------- boot: the studio splash, then AE on the TV. The TV hosts the room; the phones are the players (pad.html) ----------
import { CONFIG, QS, TEST } from './kit/config.js';
import { Net } from './kit/net.js';
import { createRenderer, createQuality, statsMeter } from './kit/quality.js';
import { createCouch } from './kit/couch.js';
import { splash } from './kit/splash.js';
import { setVolume, sfx, libSound } from './kit/audio.js';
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
let muted = !!QS.get('mute'); addEventListener('keydown', e => { if (e.code === 'KeyM' && e.target.tagName !== 'INPUT') { muted = !muted; setVolume(muted ? 0 : 0.8); } });

const fit = () => { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); game && game.resize(w, h); };
addEventListener('resize', fit);

(async () => {
  // the name tags are drawn on a canvas: the font has to be in before the first one is made
  const font = document.fonts && document.fonts.load ? document.fonts.load('800 38px Oxanium').catch(() => { }) : null;
  await Promise.all([splash(), font]);
  game = createGame({ renderer, net, couch, quality });
  game.onQuality(quality.level, quality.L(), true); fit();
  let error = null; try { await net.hostRoom({ name: 'TV', color: CONFIG.colors[0] }); } catch (e) { error = e; console.warn('[ae] no room', e); }
  game.start({ error });
  window.AE = game; window.KIT = { net, couch, quality, renderer, CONFIG }; // for the console and the headless tests
  // One frame draws once, but the world may take several steps to catch up after a slow frame (a TV browser hiccup
  // must not turn into slow motion). A step is never longer than 1/30 s, and never more than 5 a frame.
  const STEP = 1 / 30; let last = performance.now();
  const frame = now => {
    requestAnimationFrame(frame);
    let dt = Math.min(0.17, (now - last) / 1000); last = now; const real = dt;
    couch.update(dt);
    if (dt <= STEP * 1.5) game.frame(dt, true);
    else { let n = Math.min(5, Math.ceil(dt / STEP)); const d = dt / n; while (n-- > 0) { game.frame(d, n === 0); couch.clearEdges(); } } // a tap is one press, not one per step
    quality.tick(real, game.state === 'game'); stats(real);
  };
  requestAnimationFrame(frame);
  // a hidden tab gets no animation frames: keep the night going at 10 steps a second
  setInterval(() => { if (document.hidden) { couch.update(0.1); for (let i = 0; i < 3; i++) { game.frame(1 / 30, false); couch.clearEdges(); } last = performance.now(); } }, 100);
})();
