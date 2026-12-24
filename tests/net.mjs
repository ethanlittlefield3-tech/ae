// ---------- headless test: what goes wrong with the connection on a real night, and what the TV and the phones do about it ----------
// The join service is out of reach, a lookup hangs, a phone's wifi dies with the stick held, the same phone opens the
// link twice, the join service blinks mid-night, the TV's page is reloaded, a game has to be stopped.
// One TV and seven phones on a local PeerJS broker, as in tests/ae.mjs. A dead link is played by muting a page's own
// data channels (nothing in, nothing out): that is all a page ever sees of dead wifi. Usage: node tests/net.mjs (after npm run build).
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdirSync } from 'node:fs';
import { serve } from '../tools/serve.mjs';
const require = createRequire(import.meta.url);
let playwright; try { playwright = require('playwright'); } catch { playwright = await import('playwright'); }
const { chromium, devices } = playwright;

const PORT = 8098, PEER = 9003, PEER2 = 9004, TURN = 9005, NET = `nosplash=1&nofs=1&peerhost=127.0.0.1&peerport=${PEER}&turn=off`;
const SLOW = Math.max(1, +process.env.TEST_SLOW || 1), NAMES = ['ANNA', 'BO', 'CAZ', 'DEX', 'EDIE', 'FINN', 'GUS'];
mkdirSync('tests/out', { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const startPeer = port => spawn(process.execPath, ['tools/peerserver.cjs'], { stdio: 'ignore', env: { ...process.env, PORT: String(port) } });
let peer = startPeer(PEER), peer2 = null;
const http = serve('dist', PORT);
const turn = createServer((req, res) => { // a relay lookup that hangs (never another word), or one that answers after four and a half seconds (/late)
  res.setHeader('access-control-allow-origin', '*');
  if (req.url.startsWith('/late')) setTimeout(() => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify([{ urls: 'turn:127.0.0.1:9', username: 'u', credential: 'c' }])); }, 4500);
}).listen(TURN);
await sleep(800);

const results = []; const ok = (name, pass, info = '') => { results.push(!!pass); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  (' + info + ')' : ''}`); };
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [], logs = [];
async function open(name, url, ctxOpts = {}, ctx = null, init = null) {
  ctx = ctx || await browser.newContext({ viewport: { width: 1280, height: 720 }, ...ctxOpts });
  await ctx.addInitScript(() => { try { if (!localStorage.getItem('nk-quality-nk-ae')) localStorage.setItem('nk-quality-nk-ae', 'low'); } catch { } });
  if (init) await ctx.addInitScript(init);
  const page = await ctx.newPage(); page.on('pageerror', e => errors.push(`${name}: ${e.message} @ ${((e.stack || '').split('\n')[1] || '').trim().slice(0, 120)}`));
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') logs.push(`${name} ${m.text().slice(0, 160)}`); });
  await page.goto(url, { timeout: 60000 * SLOW }); return page;
}
const waitFor = async (page, fn, arg, ms = 30000) => { try { await page.waitForFunction(fn, arg, { timeout: ms * SLOW, polling: 50 }); return true; } catch { return false; } };
const timed = async (page, fn, arg, ms) => { const t0 = Date.now(); return (await waitFor(page, fn, arg, ms)) ? Date.now() - t0 : -1; };
const tv$ = (fn, arg) => tv.evaluate(fn, arg);
const playing = p => waitFor(p, () => document.body.classList.contains('playing') && !document.body.classList.contains('lost'), null, 20000);
// nothing in, nothing out, and the browser's own check of the path says "disconnected": a dead link, as a page sees one
const mute = page => page.evaluate(() => { for (const c of [PAD.net.hostConn, PAD.net.fastConn]) if (c) { c._handleDataMessage = () => { }; if (c.dataChannel) c.dataChannel.send = () => { }; if (c.peerConnection) Object.defineProperty(c.peerConnection, 'iceConnectionState', { get: () => 'disconnected', configurable: true }); } });
const hold = async ph => { const z = await ph.locator('#zl').boundingBox(), x = z.x + z.width / 2, y = z.y + z.height / 2; await ph.mouse.move(x, y); await ph.mouse.down(); await ph.mouse.move(x + 60, y, { steps: 4 }); };
const stickOf = i => tv$(i => AE.seats.ctl(AE.seats.list[i]).x, i);
const tvLines = name => logs.filter(l => l.startsWith(name + ' ') && !/GL Driver|GPU stall/.test(l)).length;
// ----- zoom on a phone (see src/kit/nozoom.js) -----
const zoomOf = p => p.evaluate(() => Math.round(document.documentElement.clientWidth / visualViewport.width * 100) / 100);
// a browser that ignores what the page asks for, as Safari does on an iPhone: no scale limits, no touch-action
const likeSafari = async p => { await p.evaluate(() => { document.querySelector('meta[name=viewport]').content = 'width=device-width,initial-scale=1'; const s = document.createElement('style'); s.textContent = '*{touch-action:auto!important}'; document.head.appendChild(s); }); await drawn(p); };
const touch = (cdp, type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
// what the fingers did reaches the page's own numbers with its next frame: wait for two of them, however slowly the machine draws
const drawn = async p => { await p.waitForTimeout(350); await p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 60))))); };
// two real fingers on a line through x, y, from d0 to d1 px from the middle (apart, or together)
const pinch = async (p, cdp, x, y, d0, d1) => {
  const pts = d => [{ x: x - d, y, id: 1 }, { x: x + d, y, id: 2 }];
  await touch(cdp, 'touchStart', pts(d0)); for (let i = 1; i <= 12; i++) { await touch(cdp, 'touchMove', pts(d0 + (d1 - d0) * i / 12)); await p.waitForTimeout(16); }
  await touch(cdp, 'touchEnd', []); await drawn(p);
};
const quickTaps = async (p, x, y, n) => { for (let i = 0; i < n; i++) { await p.touchscreen.tap(x, y); await p.waitForTimeout(70); } };
let tv, phones = [];

try {
  // ================= the TV starts while the join service is out of reach =================
  const tvA = await open('tvA', `http://127.0.0.1:${PORT}/?nosplash=1&nofs=1&peerhost=127.0.0.1&peerport=${PEER2}&turn=off&test=1&mute=1`);
  ok('With the join service out of reach the TV still shows the line-up (it used to stay black)', await waitFor(tvA, () => window.AE && AE.state === 'lobby', null, 8000));
  ok('...with no code to scan yet: it says the room is opening', await tvA.evaluate(() => !document.querySelector('#ae-q svg') && /Opening the room/.test(document.getElementById('ae-link').textContent) && !KIT.net.brokerUp));
  ok('...and after a moment it says why phones cannot join', await waitFor(tvA, () => /join service/.test(document.getElementById('ae-err').textContent), null, 12000), await tvA.evaluate(() => document.getElementById('ae-err').textContent));
  await tvA.keyboard.press('KeyK');
  ok('...the keyboard seat still sits down', await waitFor(tvA, () => AE.seats.list.length === 1 && AE.seats.list[0].kb, null, 5000));
  await tvA.screenshot({ path: 'tests/out/tv-no-join-service.png' });
  const linesA = tvLines('tvA');
  ok('...and it tries again without flooding the console', linesA < 24, linesA + ' lines');
  peer2 = startPeer(PEER2);
  const upA = await timed(tvA, () => KIT.net.brokerUp && !!document.querySelector('#ae-q svg path') && document.getElementById('ae-code').textContent === KIT.net.code && !document.getElementById('ae-err').textContent, null, 30000);
  ok('When the join service is back the code goes up by itself', upA >= 0, upA + ' ms');
  const phA = await open('phoneA', (await tvA.evaluate(() => KIT.net.padLink())) + '&nofs=1', devices['iPhone 13']);
  ok('...and a phone that scans it sits down', await waitFor(tvA, () => AE.seats.list.length === 2 && AE.seats.list[1].on, null, 15000) && await playing(phA));
  await phA.context().close(); await tvA.context().close(); peer2.kill(); peer2 = null;

  // ================= a TURN lookup that never answers; a phone that refuses storage =================
  const hang = encodeURIComponent(`http://127.0.0.1:${TURN}/hang`);
  const tvB = await open('tvB', `http://127.0.0.1:${PORT}/?nosplash=1&nofs=1&peerhost=127.0.0.1&peerport=${PEER}&turn=${hang}&test=1&mute=1`);
  const upB = await timed(tvB, () => window.AE && AE.state === 'lobby' && KIT.net.brokerUp && !!document.querySelector('#ae-q svg path'), null, 6000);
  ok('A relay lookup that never answers does not hold up the room (the TV used to wait on it for ever)', upB >= 0, upB + ' ms');
  const phB = await open('phoneB', (await tvB.evaluate(() => KIT.net.padLink())) + '&nofs=1', devices['iPhone 13']);
  ok('...and a phone still gets in once its own lookup gives up', await waitFor(tvB, () => AE.seats.list.length === 1 && AE.seats.list[0].on, null, 15000));
  await phB.context().close();
  const phC = await open('phoneC', (await tvB.evaluate(() => KIT.net.padLink())).replace(/&turn=[^&]*/, '&turn=off') + '&nofs=1', devices['iPhone 13'], null,
    () => { for (const k of ['localStorage', 'sessionStorage']) Object.defineProperty(window, k, { get() { throw new DOMException('The operation is insecure.', 'SecurityError'); } }); });
  ok('A phone whose browser refuses storage (cookies blocked) still gets in', await playing(phC) && await waitFor(tvB, () => AE.seats.list.some(s => s.on), null, 8000));
  await phC.context().close(); await tvB.context().close();
  const late = encodeURIComponent(`http://127.0.0.1:${TURN}/late`);
  const tvL = await open('tvL', `http://127.0.0.1:${PORT}/?nosplash=1&nofs=1&peerhost=127.0.0.1&peerport=${PEER}&turn=${late}&test=1&mute=1`);
  const upL = await timed(tvL, () => window.AE && AE.state === 'lobby' && KIT.net.brokerUp && !!document.querySelector('#ae-q svg path'), null, 4000);
  ok('A relay lookup that answers late does not hold up the room either', upL >= 0 && !(await tvL.evaluate(() => KIT.net.peer.options.config.iceServers.some(s => /^turn:/.test(s.urls)))), upL + ' ms');
  ok('...and its list is put to use when it does arrive, and kept for the next join (it used to be thrown away)', await waitFor(tvL, () => KIT.net.peer.options.config.iceServers.some(s => /^turn:/.test(s.urls)) && /turn:127/.test(localStorage.getItem('nk-ice') || ''), null, 9000));
  await tvL.context().close();

  // ================= a night: one TV, seven phones =================
  // A window nobody can see, played out by the browser's own rules (a headless page is never hidden): no animation frames,
  // the page's clocks slowed to one tick a second, and the page told it is hidden. __sight(frames, clock, hidden) sets each.
  const tvInit = () => {
    window.__locks = 0; const wl = { request: async () => { window.__locks++; return { addEventListener() { }, release: async () => { } }; } }; Object.defineProperty(Navigator.prototype, 'wakeLock', { get: () => wl, configurable: true });
    const raf = window.requestAnimationFrame.bind(window), si = window.setInterval.bind(window); let parked = [], noraf = false, slow = false;
    window.requestAnimationFrame = cb => { if (noraf) { parked.push(cb); return 0; } return raf(cb); };
    window.setInterval = (fn, ms, ...a) => { let at = 0; return si((...b) => { if (slow && ms < 1000) { const now = performance.now(); if (now - at < 1000) return; at = now; } fn(...b); }, ms, ...a); };
    window.__sight = (frames, clock, hidden) => {
      noraf = !frames; slow = !clock; if (frames) { const p = parked; parked = []; p.forEach(cb => raf(cb)); }
      Object.defineProperty(document, 'hidden', { get: () => !!hidden, configurable: true }); Object.defineProperty(document, 'visibilityState', { get: () => hidden ? 'hidden' : 'visible', configurable: true }); document.dispatchEvent(new Event('visibilitychange'));
    };
  };
  tv = await open('tv', `http://127.0.0.1:${PORT}/?${NET}&test=1&mute=1&hold=9000`, {}, null, tvInit);
  ok('The TV opens a room', await waitFor(tv, () => window.AE && AE.state === 'lobby' && KIT.net.brokerUp && !!document.querySelector('#ae-q svg path')));
  const CODE = await tv$(() => KIT.net.code);
  ok('The TV asks the browser to keep its screen awake', await waitFor(tv, () => window.__locks >= 1 && KIT.awake === true, null, 5000));
  const phoneUrl = `http://127.0.0.1:${PORT}/pad.html?room=${CODE}&${NET}`;
  const fakeShare = () => { Object.defineProperty(Navigator.prototype, 'share', { value: async d => { window.__shared = d; }, configurable: true, writable: true }); };
  let first = 0;
  for (let i = 0; i < 7; i++) { const t0 = Date.now(); phones.push(await open('phone' + (i + 1), phoneUrl, i % 2 ? devices['iPhone 13'] : devices['Pixel 7 landscape'], null, i === 1 ? fakeShare : null)); await waitFor(tv, n => AE.seats.list.length === n, i + 1); if (!i) first = Date.now() - t0; }
  ok('Seven phones sit down', await waitFor(tv, () => AE.seats.list.length === 7 && AE.seats.list.every(s => s.on)));
  ok('A phone is in its seat within three seconds of opening the link', first < 3000 * SLOW, first + ' ms');
  for (let i = 0; i < 7; i++) await phones[i].locator('#fname').fill(NAMES[i]);
  // ----- a button tapped again and again (to a phone's browser, two quick taps are a double tap) -----
  {
    const ph = phones[1], row = ph.locator('.frow').first(), id = await row.getAttribute('data-r'), b = await row.locator('button[data-d="1"]').boundingBox();
    const at = () => ph.evaluate(id => PAD.S.form[id] | 0, id), n = await ph.evaluate(id => PAD.S.ui.rows.find(r => r.id === id).options.length, id), v0 = await at();
    await quickTaps(ph, b.x + b.width / 2, b.y + b.height / 2, 3);
    await waitFor(ph, ([id, v, n]) => ((PAD.S.form[id] | 0) - v + n) % n === 3 % n, [id, v0, n], 3000); await ph.waitForTimeout(300); // (and then no fourth step)
    const v1 = await at();
    ok('Three quick taps on an arrow of the body builder step three times: none lost, none doubled', n > 3 && (v1 - v0 + n) % n === 3, `${v0} -> ${v1} of ${n}`);
  }
  for (const p of phones) await p.locator('[data-go]').click();
  await waitFor(tv, () => AE.seats.list.every(s => s.ready)); await waitFor(tv, () => AE.pg && AE.pg.count === 7, null, 20000);

  // ================= no zoom by accident on a phone =================
  // Mashing a button is a double tap to the phone's browser and two thumbs moving apart are a pinch. An iPhone's browser
  // ignores what the page says about that, so the page refuses the gestures itself (src/kit/nozoom.js).
  {
    const ph = phones[1], cdp = await ph.context().newCDPSession(ph), mid = async sel => { const b = await ph.locator(sel).first().boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
    await waitFor(ph, () => !!document.querySelector('.bigb') && !!document.getElementById('zl'), null, 8000);
    const [bx, by] = await mid('.bigb'), [sx, sy] = await mid('#zl'), c0 = await ph.evaluate(() => PAD.S.c[0]);
    await quickTaps(ph, bx, by, 4);
    ok('Four quick taps on a big button are four presses', await waitFor(ph, c => ((PAD.S.c[0] - c) & 255) === 4, c0, 3000), ((await ph.evaluate(() => PAD.S.c[0])) - c0) + ' presses');
    { // a screen that is one big button, drawn anew a few times (each used to add a listener of its own: one tap, four presses)
      for (const l of ['A', 'B', 'C']) { await tv$(l => { const s = AE.seats.list[1]; window.__ui1 ??= s.ui; AE.seats.screen(s, { kind: 'one', label: l }); }, l); await waitFor(ph, l => document.querySelector('.bigb')?.textContent.trim() === l, l, 5000); }
      const c1 = await ph.evaluate(() => PAD.S.c[0]); await ph.locator('.bigb').click(); await ph.waitForTimeout(150);
      const n = await ph.evaluate(c => (PAD.S.c[0] - c) & 255, c1); ok('One tap is one press, however often the button was drawn', n === 1, n + ' presses');
      await tv$(() => AE.seats.screen(AE.seats.list[1], window.__ui1)); await waitFor(ph, () => !!document.getElementById('zl'), null, 5000); }
    await likeSafari(ph);
    const [tx, ty] = await mid('#pbar'); await pinch(ph, cdp, tx, ty, 20, 120);
    ok('Two fingers moving apart do not zoom the phone page, even in a browser that ignores the page\'s settings as an iPhone does', (await zoomOf(ph)) === 1, 'zoom ' + await zoomOf(ph));
    await touch(cdp, 'touchStart', [{ x: sx, y: sy, id: 1 }]); await touch(cdp, 'touchStart', [{ x: sx, y: sy, id: 1 }, { x: bx, y: by, id: 2 }]);
    for (let i = 1; i <= 10; i++) { await touch(cdp, 'touchMove', [{ x: sx - i * 5, y: sy + i * 3, id: 1 }, { x: bx, y: by, id: 2 }]); await ph.waitForTimeout(16); }
    const both = await waitFor(ph, () => PAD.S.mx < -0.5 && PAD.held.size === 1, null, 3000), was = await ph.evaluate(() => PAD.S.mx + ' ' + PAD.held.size);
    await touch(cdp, 'touchEnd', []); await drawn(ph);
    ok('...nor a thumb on the stick and a thumb on a button moving apart, and both keep working', both && (await zoomOf(ph)) === 1, `zoom ${await zoomOf(ph)}, stick and buttons held: ${was}`);
    // zoomed anyway: a pinch the page never sees as touches
    await cdp.send('Input.synthesizePinchGesture', { x: 190, y: 400, scaleFactor: 2, relativeSpeed: 800 });
    const bar = await waitFor(ph, () => PAD.zoomed && !!document.getElementById('nk-unzoom'), null, 5000);
    const geo = await ph.evaluate(() => { const b = document.getElementById('nk-unzoom'), r = b && b.getBoundingClientRect(), v = visualViewport; return r && { bar: [r.left, r.top, r.right, r.bottom].map(Math.round), shows: [v.offsetLeft, v.offsetTop, v.offsetLeft + v.width, v.offsetTop + v.height].map(Math.round), text: b.textContent }; });
    ok('A phone page that is zoomed anyway says so, in a bar across the top of what shows', bar && !!geo && [0, 1, 2].every(i => Math.abs(geo.bar[i] - geo.shows[i]) <= 1) && geo.bar[3] < geo.shows[3] && /Zoomed in/.test(geo.text), JSON.stringify(geo));
    await ph.screenshot({ path: 'tests/out/phone-zoomed.png' });
    await ph.evaluate(() => { window.__fits = 0; addEventListener('resize', () => window.__fits++); });
    for (let i = 0; i < 3 && (await zoomOf(ph)) > 1; i++) await pinch(ph, cdp, 195, 400, 90, 15);
    ok('...and steps aside, so two fingers moving together zoom it back out (the buttons used to block that)', (await zoomOf(ph)) === 1 && await waitFor(ph, () => !PAD.zoomed && !document.getElementById('nk-unzoom'), null, 5000), 'zoom ' + await zoomOf(ph));
    ok('...and then tells the page to fit itself again', await waitFor(ph, () => window.__fits > 0, null, 3000));
    await cdp.send('Input.synthesizePinchGesture', { x: 190, y: 400, scaleFactor: 1.7, relativeSpeed: 800 }); await waitFor(ph, () => !!document.getElementById('nk-unzoom'), null, 5000);
    const before = ph.url(), at = await ph.evaluate(() => { const b = document.getElementById('nk-unzoom').getBoundingClientRect(), v = visualViewport; return [(b.left + b.width / 2 - v.offsetLeft) * v.scale, (b.top + b.height / 2 - v.offsetTop) * v.scale]; });
    await ph.touchscreen.tap(at[0], at[1]);
    const fresh = await waitFor(ph, u => location.href !== u && document.body.classList.contains('playing') && !document.body.classList.contains('lost') && !!document.querySelector('.bigb'), before, 20000);
    ok('A tap on the bar opens the phone page afresh, the one thing that always resets the zoom', fresh && (await zoomOf(ph)) === 1, 'zoom ' + await zoomOf(ph));
    ok('...and the phone is back in its own seat', await waitFor(tv, () => AE.seats.list.length === 7 && AE.seats.list.every(s => s.on && s.ready) && AE.seats.list[1].name === 'BO' && KIT.net.players.size === 8 && KIT.couch.pads.size === 7, null, 8000), JSON.stringify(await tv$(() => [AE.seats.list.map(s => s.name + (s.on ? '' : ':off')).join(), KIT.net.players.size, KIT.couch.pads.size])));
  }

  await tv$(() => { window.__gone = []; window.__back = []; AE.seats.on('gone', s => __gone.push(s.name)); AE.seats.on('back', (s, wasOn) => __back.push(s.name + (wasOn ? ':swap' : ':back'))); });

  // ----- INVITE: anyone in the line-up can pass the room on -----
  ok('Every phone in the line-up has INVITE', (await Promise.all(phones.map(p => waitFor(p, () => !!document.querySelector('.opts.links button[data-id="_invite"][data-share]'), null, 8000)))).every(Boolean));
  await phones[1].locator('.opts.links button[data-id="_invite"]').click();
  ok('INVITE opens the phone\'s share sheet with the join link', await waitFor(phones[1], c => window.__shared && new RegExp('/pad\\.html\\?room=' + c).test(window.__shared.url) && window.__shared.text.includes(c), CODE, 5000), JSON.stringify(await phones[1].evaluate(() => window.__shared || null)));
  await phones[2].evaluate(() => { navigator.clipboard.writeText = async t => { window.__copied = t; }; }); await phones[2].locator('.opts.links button[data-id="_invite"]').click();
  ok('...or copies it where a browser has no share sheet, and says so', await waitFor(phones[2], c => new RegExp('/pad\\.html\\?room=' + c).test(window.__copied || '') && /LINK COPIED/.test(document.querySelector('.opts.links button[data-id="_invite"]').textContent), CODE, 5000));
  ok('...and nothing is sent to the TV', await tv$(() => AE.state === 'lobby' && AE.seats.list.every(s => s.ready)));
  await phones[1].screenshot({ path: 'tests/out/phone-invite.png' });

  // ----- the stick stands still: one middle, wherever the thumb lands -----
  const ring = p => p.evaluate(() => { const r = document.getElementById('sl').getBoundingClientRect(), z = document.getElementById('zl').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, d: r.width, zx: z.x + z.width / 2, zy: z.y + z.height / 2 }; });
  const push = async (p, dx, dy) => { const c = await ring(p); await p.mouse.move(c.x + dx, c.y + dy); await p.mouse.down(); const v = await p.evaluate(() => [PAD.S.mx, PAD.S.my]), after = await ring(p); await p.mouse.move(c.x + dx * 6, c.y + dy * 6, { steps: 3 }); const end = await ring(p); await p.mouse.up(); return { v, still: [after, end].every(r => Math.abs(r.x - c.x) < 1 && Math.abs(r.y - c.y) < 1), rest: await p.evaluate(() => PAD.S.mx === 0 && PAD.S.my === 0) }; };
  for (const [k, how] of [[0, 'sideways'], [1, 'upright']]) {
    const p = phones[k]; await waitFor(p, () => !!document.getElementById('zl'), null, 8000);
    const r = await ring(p), a = await push(p, 40, 0), b = await push(p, 0, -40);
    ok(`Held ${how}, the stick is big (170 px or more across) and stands in the middle of its half`, r.d >= 170 && Math.abs(r.x - r.zx) < 1 && Math.abs(r.y - r.zy) < 1, Math.round(r.d) + ' px');
    ok('...a thumb that lands right of its middle already steers right, one above it forward, and the stick never moves', a.v[0] > 0.4 && a.v[0] < 0.8 && Math.abs(a.v[1]) < 0.05 && b.v[1] > 0.4 && Math.abs(b.v[0]) < 0.05 && a.still && b.still && a.rest && b.rest, JSON.stringify([a, b]));
  }

  // ----- sideways on a phone whose rotation is locked -----
  { const p = phones[1]; await p.locator('#pside').click();
    ok('TURN draws the page a quarter turned on a phone whose rotation is locked: wide, with nothing off the glass', await waitFor(p, () => { const q = document.getElementById('pp'), r = q.getBoundingClientRect(); return PAD.side && q.offsetWidth === innerHeight && q.offsetHeight === innerWidth && Math.abs(r.x) < 1 && Math.abs(r.y) < 1 && [...document.querySelectorAll('#zl,.bigb,#pbar')].every(e => { const b = e.getBoundingClientRect(); return b.left >= -1 && b.top >= -1 && b.right <= innerWidth + 1 && b.bottom <= innerHeight + 1; }); }, null, 4000));
    const f = await push(p, 40, 0), r = await push(p, 0, 40); // (the glass's right is the page's up, the glass's down its right)
    ok('...and the stick turns with it: up is up for whoever holds it', f.v[1] > 0.4 && Math.abs(f.v[0]) < 0.05 && r.v[0] > 0.4 && Math.abs(r.v[1]) < 0.05 && f.still && r.still, JSON.stringify([f.v, r.v]));
    await p.screenshot({ path: 'tests/out/phone-turned.png' }); const n0 = await p.evaluate(() => PAD.S.c[0]); await p.locator('.bigb[data-i="0"]').click();
    ok('...its buttons work where they are drawn', await waitFor(p, n => ((PAD.S.c[0] - n) & 255) === 1, n0, 3000));
    await p.locator('#pside').click(); ok('...and UPRIGHT turns it back', await waitFor(p, () => !PAD.side && document.getElementById('pp').offsetWidth === innerWidth, null, 3000)); }

  // ----- a pick made in a hurry: buttons that fill the phone and are sent by the press -----
  { const p = phones[1]; await tv$(() => { window.__pk = []; AE.seats.on('pick', (s, id) => { if (/^pd/.test(id)) __pk.push(id); }); window.__was = AE.seats.list[1].ui; });
    const pads = ui => tv$(ui => AE.seats.screen(AE.seats.list[1], { kind: 'pick', pads: true, title: 'Quick', wide: 4, options: ['A', 'B', 'C', 'D'].map((l, i) => ({ id: 'pd' + l, label: l, color: '#4FF0FF', off: ui.off === l, icon: i ? 'M10 10L90 10L50 90Z' : '"><img src=x>' })) }), ui);
    const boxes = () => p.evaluate(() => [...document.querySelectorAll('.padb')].map(b => { const r = b.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round); })), at = async id => { const r = await p.locator(`.padb[data-id="${id}"]`).boundingBox(); await p.mouse.move(r.x + r.width / 2, r.y + r.height / 2); };
    const sent = () => tv$(() => __pk.splice(0).join()), quiet = async () => { await p.waitForTimeout(400); return sent(); };
    await pads({ off: 'D' }); ok('Buttons that fill the phone: four of them take most of the glass, a picture that is not a path is left out', await waitFor(p, () => { const q = [...document.querySelectorAll('.padb')].map(b => b.getBoundingClientRect()); return q.length === 4 && q.every(r => r.x >= 0 && r.y >= 0 && r.right <= innerWidth && r.bottom <= innerHeight) && q.reduce((a, r) => a + r.width * r.height, 0) > innerWidth * innerHeight * 0.6 && document.querySelectorAll('.padb svg').length === 3 && !document.querySelector('.padb img'); }, null, 5000), JSON.stringify(await boxes()));
    await at('pdB'); await p.mouse.down(); const early = await waitFor(tv, () => __pk.length === 1, null, 5000);
    ok('...a press is sent while the finger is still down', early && await sent() === 'pdB');
    await p.mouse.up(); ok('...and lifting it sends nothing more', await quiet() === '');
    await at('pdA'); await p.mouse.down(); await waitFor(tv, () => __pk.length === 1, null, 5000); await tv$(() => AE.seats.screen(AE.seats.list[1], { kind: 'pick', cols: 1, options: ['X', 'Y', 'Z'].map(l => ({ id: 'pd' + l, label: l })) })); await waitFor(p, () => !!document.querySelector('[data-id="pdX"]'), null, 5000); { const r = await p.locator('[data-id="pdX"]').boundingBox(); await p.mouse.move(r.x + r.width / 2, r.y + r.height / 2); } await p.mouse.up();
    ok('...not even when another screen came up under the finger', await quiet() === 'pdA'); await p.locator('[data-id="pdY"]').click(); ok('...whose own buttons work', await quiet() === 'pdY');
    await pads({ off: 'D' }); await waitFor(p, () => !!document.querySelector('.padb'), null, 5000); await at('pdD'); await p.mouse.down(); await p.mouse.up(); ok('...a button that is off sends nothing', await quiet() === '');
    await p.locator('.padb[data-id="pdC"]').focus(); await p.keyboard.press('Enter'); ok('...Enter works too, once', await quiet() === 'pdC');
    { const cdp = await p.context().newCDPSession(p), r = await p.locator('.padb[data-id="pdB"]').boundingBox(), pt = [{ x: r.x + r.width / 2, y: r.y + r.height / 2, id: 1 }]; for (let i = 0; i < 2; i++) { await touch(cdp, 'touchStart', pt); await touch(cdp, 'touchEnd', []); await p.waitForTimeout(60); } ok('...two quick taps of a finger are two presses, and no zoom', await quiet() === 'pdB,pdB' && await zoomOf(p) === 1); await cdp.detach(); }
    await p.locator('#pside').click(); await waitFor(p, () => PAD.side, null, 3000); const T = await boxes();
    ok('...with TURN they lie side by side (wide: 4), all on the glass', T.length === 4 && T.every(b => b[0] === T[0][0] && b[0] >= 0 && b[1] >= 0) && T.every((b, i) => !i || b[1] > T[i - 1][1]), JSON.stringify(T)); await p.screenshot({ path: 'tests/out/phone-pads-turned.png' });
    await at('pdC'); await p.mouse.down(); await p.mouse.up(); ok('...and work where they are drawn', await quiet() === 'pdC');
    await p.locator('#pside').click(); await waitFor(p, () => !PAD.side, null, 3000); await tv$(() => AE.seats.screen(AE.seats.list[1], __was)); await waitFor(p, () => !!document.getElementById('zl'), null, 5000); }

  // ----- the controller as an app on the Home Screen -----
  { const man = await (await fetch(`http://127.0.0.1:${PORT}/pad.webmanifest`)).json(), icons = await Promise.all(man.icons.map(async i => (await fetch(`http://127.0.0.1:${PORT}/${i.src}`)).status === 200));
    ok('Android can install the controller: a manifest with a start, a full screen and icons that are there', man.start_url === 'pad.html' && man.scope === 'pad.html' && man.display === 'fullscreen' && ['192x192', '512x512'].every(z => man.icons.some(i => i.sizes === z)) && icons.every(Boolean) && await phones[0].evaluate(() => !!document.querySelector('link[rel=manifest]')));
    const p = phones[1], url0 = p.url(); await p.locator('.opts.links [data-app]').click();
    ok('GET THE APP on an iPhone says how, step by step, and gives it no manifest (it must keep the address of the moment)', await waitFor(p, () => /Add to Home Screen/.test(document.getElementById('papp').textContent) && getComputedStyle(document.getElementById('papp')).display !== 'none' && !document.querySelector('link[rel=manifest]'), null, 3000));
    await p.screenshot({ path: 'tests/out/phone-get-app.png' });
    const saved = p.url(), uid = await p.evaluate(() => PAD.uid); await p.locator('#papp [data-x]').click();
    ok('...the address it is added from says who this phone is, and only while that sheet is up', /[?&]me=/.test(saved) && p.url() === url0 && !/me=/.test(await p.evaluate(() => PAD.joinLink())));
    const app = await open('app', saved + '&nosplash=1&nofs=1&asapp=1', devices['iPhone 13']); // the app: a storage of its own, the address it was added from
    ok('Opened from the Home Screen it takes over the same seat, name and all, and lies sideways by itself', await playing(app) && await waitFor(tv, u => AE.seats.list.length === 7 && AE.seats.list[1].uid === u && AE.seats.list[1].name === 'BO' && AE.seats.list[1].on, uid, 8000) && await waitFor(app, () => PAD.app && PAD.side && !document.querySelector('[data-app]'), null, 6000));
    await app.screenshot({ path: 'tests/out/phone-app.png' });
    ok('...and the page in the browser steps back', await waitFor(p, () => document.body.classList.contains('lost'), null, 6000));
    await app.evaluate(() => localStorage.setItem('nk-room', JSON.stringify({ c: 'OLDRM', t: Date.now() - 86400e3 }))); await app.reload();
    ok('Opened on another night it asks for the code instead of looking for a room that is gone', await waitFor(app, () => !document.body.classList.contains('playing') && document.getElementById('pjcode').value === '' && !document.getElementById('pjgo').disabled, null, 5000));
    await app.locator('#pjcode').fill(CODE); await app.locator('#pjgo').click(); ok('...and the code on the TV lets it in', await playing(app));
    const other = await open('other', saved.replace(/room=[^&]*/, 'room=') + '&nosplash=1', devices['iPhone 13']);
    ok('That address opened in somebody else\'s browser does not make them this phone', await other.evaluate(u => PAD.uid !== u, uid)); await other.context().close();
    await p.locator('#prejoin').click(); await playing(p); await app.context().close(); await waitFor(tv, () => AE.seats.list.length === 7 && AE.seats.list[1].on, null, 8000); await tv$(() => { __gone.length = __back.length = 0; }); }

  // ----- the same phone opens the link again while the house is full -----
  const again = await phones[2].context().newPage(); await again.goto(phoneUrl);
  ok('The same phone opening the link again gets straight in, full house or not (it used to be told "Full house")', await playing(again), await again.evaluate(() => document.getElementById('pjerr').textContent));
  ok('...into its own seat: still seven, same name', await tv$(() => AE.seats.list.length === 7 && AE.seats.list[2].name === 'CAZ' && AE.seats.list[2].on && KIT.net.players.size === 8 && KIT.couch.pads.size === 7), JSON.stringify(await tv$(() => [AE.seats.list.length, KIT.net.players.size, KIT.couch.pads.size])));
  ok('...the page it left says so, and offers to take over', await waitFor(phones[2], () => document.body.classList.contains('lost') && /another page/.test(document.getElementById('plostwhy').textContent) && /this page/i.test(document.getElementById('prejoin').textContent), null, 5000));
  await again.waitForTimeout(2500);
  ok('...without the two pages fighting over the seat', await phones[2].evaluate(() => document.body.classList.contains('lost')) && await again.evaluate(() => document.body.classList.contains('playing') && !document.body.classList.contains('lost')));
  await phones[2].locator('#prejoin').click();
  ok('"Play on this page" takes the seat back', await playing(phones[2]) && await waitFor(again, () => document.body.classList.contains('lost'), null, 5000) && await tv$(() => AE.seats.list.length === 7 && AE.seats.list[2].on));
  ok('...and the TV never thought anybody left', await tv$(() => __gone.length === 0 && __back.join() === 'CAZ:swap,CAZ:swap'), await tv$(() => __gone.join() + ' / ' + __back.join()));
  await again.close();

  // ----- a phone's link dies with the stick held -----
  await hold(phones[1]);
  ok('A held stick reaches the TV', await waitFor(tv, () => AE.seats.ctl(AE.seats.list[1]).x > 0.8, null, 5000), await stickOf(1));
  await mute(phones[1]);
  const let1 = await timed(tv, () => Math.abs(AE.seats.ctl(AE.seats.list[1]).x) < 0.05, null, 5000);
  ok('When its link dies the character stops within two seconds (the stick used to stay held for fifteen)', let1 >= 0 && let1 < 2000 * SLOW, let1 + ' ms');
  const saw1 = await timed(phones[1], () => document.body.classList.contains('lost'), null, 12000);
  ok('The phone notices the dead link by itself (it used to show live buttons for half a minute)', saw1 >= 0, saw1 + ' ms');
  ok('...joins again by itself', await playing(phones[1]));
  ok('...and was never out of its seat: the TV did not call a drop', await tv$(() => AE.seats.list.length === 7 && AE.seats.list[1].on && AE.seats.list[1].name === 'BO' && !__gone.includes('BO') && __back.includes('BO:swap')), await tv$(() => __gone.join() + ' / ' + __back.join()));
  await phones[1].mouse.up(); await waitFor(phones[1], () => !!document.getElementById('zl'), null, 8000); await hold(phones[1]);
  ok('...its stick works again', await waitFor(tv, () => AE.seats.ctl(AE.seats.list[1]).x > 0.8, null, 6000), await stickOf(1));
  await phones[1].mouse.up();

  // ----- the TV's page is busy for eight seconds (a slow TV building a game): nobody hangs up -----
  for (const p of phones) await p.evaluate(() => { window.__lost = 0; new MutationObserver(() => { if (document.body.classList.contains('lost')) window.__lost++; }).observe(document.body, { attributes: true, attributeFilter: ['class'] }); });
  { const g0 = await tv$(() => __gone.length + '/' + __back.length);
    await tv$(() => { const t = Date.now(); while (Date.now() - t < 8000) { } }); await tv.waitForTimeout(2500);
    ok('A TV that is busy for eight seconds loses nobody: no phone hangs up on it', (await Promise.all(phones.map(p => p.evaluate(() => window.__lost === 0 && document.body.classList.contains('playing'))))).every(Boolean) && (await tv$(() => __gone.length + '/' + __back.length)) === g0 && await tv$(() => AE.seats.list.every(s => s.on)), await tv$(() => __gone.join() + ' / ' + __back.join())); }

  // ----- the TV's page freezes for a second or three while a thumb holds a button and the stick: the TV keeps them held.
  // (The phone's words are only queued up behind the freeze. Counting that as a phone gone quiet made the button let go
  // and press again by itself: a wound-up putt fired, a grab dropped.) -----
  { const ph = phones[6]; await waitFor(ph, () => !!document.getElementById('zl') && !!document.querySelector('.bigb[data-i="0"]'), null, 8000);
    await hold(ph); await ph.locator('.bigb[data-i="0"]').dispatchEvent('pointerdown', { pointerId: 77, pointerType: 'touch', bubbles: true });
    const heldOn = await waitFor(tv, () => { const P = KIT.couch.pad(AE.seats.list[6].id); return !!P && P.down(0) && P.move.x > 0.5; }, null, 6000);
    await tv$(() => { const C = KIT.couch, up = C.update, P = C.pad(AE.seats.list[6].id); window.__flips = []; window.__calm = 0; let last = '';
      C.update = dt => { up.call(C, dt); const k = (P.down(0) ? 'held' : 'let go') + (P.pressed(0) ? ', pressed' : '') + (P.move.x > 0.5 ? '' : ', stick at rest'); window.__calm = k === 'held' ? window.__calm + 1 : 0; if (k !== last) { last = k; window.__flips.push(k); } };
      window.__watch = () => { window.__flips = []; last = ''; }; window.__unspy = () => { C.update = up; }; });
    // (the thumb's own press is still new on the frame that follows it: on a slow machine that frame comes after the spy
    // is in. The watch starts once three frames in a row have seen the button simply held.)
    const calm = await waitFor(tv, () => window.__calm >= 3, null, 6000); await tv$(() => window.__watch());
    for (const ms of [1500, 3000]) await tv$(ms => new Promise(res => setTimeout(() => { const t = performance.now(); while (performance.now() - t < ms) { } setTimeout(res, 900); }, 0)), ms);
    const flips = await tv$(() => { window.__unspy(); return window.__flips; });
    ok('A TV that freezes for a second or three keeps a held button and a held stick held (they let go and pressed again by themselves)', heldOn && calm && flips.join() === 'held', flips.join(' > '));
    await ph.evaluate(() => dispatchEvent(new PointerEvent('pointerup', { pointerId: 77, pointerType: 'touch', bubbles: true }))); await ph.mouse.up(); }

  // ----- a phone that fell asleep and cannot notice anything -----
  await phones[3].evaluate(() => clearInterval(PAD.net._dog)); await mute(phones[3]);
  const off3 = await timed(tv, () => AE.seats.list[3].on === false, null, 25000);
  ok('The TV marks a phone asleep after fifteen seconds of silence', off3 >= 12000 && off3 < 22000 * SLOW, off3 + ' ms');
  ok('...and the phone, hung up on, joins again by itself: same seat', await waitFor(tv, () => AE.seats.list.length === 7 && AE.seats.list[3].on && AE.seats.list[3].name === 'DEX', null, 15000) && await playing(phones[3]), await tv$(() => __gone.join() + ' / ' + __back.join()));

  // ----- a phone goes to its home screen with the stick held -----
  await hold(phones[4]); await waitFor(tv, () => AE.seats.ctl(AE.seats.list[4]).x > 0.8, null, 5000);
  await phones[4].evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  const let4 = await timed(tv, () => Math.abs(AE.seats.ctl(AE.seats.list[4]).x) < 0.05, null, 3000);
  ok('A phone that leaves for its home screen lets go of the stick at once', let4 >= 0 && let4 < 1200 * SLOW, let4 + ' ms');
  await phones[4].evaluate(() => { delete document.visibilityState; document.dispatchEvent(new Event('visibilitychange')); }); await phones[4].mouse.up();
  ok('...and is still in the room when it comes back', await playing(phones[4]) && await tv$(() => AE.seats.list[4].on));

  // ----- the join service goes away mid-night -----
  const n0 = tvLines('tv'); peer.kill(); await sleep(5000);
  ok('The join service going away mid-night costs nobody a seat', await tv$(() => AE.seats.list.length === 7 && AE.seats.list.every(s => s.on)));
  await hold(phones[5]);
  ok('...the sticks go on working', await waitFor(tv, () => AE.seats.ctl(AE.seats.list[5]).x > 0.8, null, 5000)); await phones[5].mouse.up();
  ok('...the line-up says new phones have to wait, and keeps its code up', await waitFor(tv, () => /join service/.test(document.getElementById('ae-err').textContent), null, 8000) && await tv$(() => !!document.querySelector('#ae-q svg path') && document.getElementById('ae-code').textContent === KIT.net.code));
  peer = startPeer(PEER);
  const upN = await timed(tv, () => KIT.net.brokerUp && !document.getElementById('ae-err').textContent, null, 30000);
  ok('...and the TV finds the join service again by itself', upN >= 0, upN + ' ms');
  const eighth = await open('phone8', phoneUrl + '&newuid=1', devices['iPhone 13']);
  ok('...so an eighth phone reaches the room again (and is told the house is full)', await waitFor(eighth, () => /full house/i.test(document.getElementById('pjerr').textContent), null, 20000), await eighth.evaluate(() => document.getElementById('pjerr').textContent));
  await eighth.context().close();
  ok('The TV kept its console quiet through all of it', tvLines('tv') - n0 < 24, (tvLines('tv') - n0) + ' lines');

  // ----- the TV's page is reloaded mid-night -----
  { const c6 = phones[6].context(); await phones[6].close(); await c6.close(); phones.pop(); } // GUS goes home first: his seat is kept too, for a while
  await waitFor(tv, () => AE.seats.list[6] && AE.seats.list[6].on === false, null, 8000);
  await tv$(() => { const L = AE.seats.list; L[0].sips = 5; L[0].wins = 2; L[1].sips = 3; L[1].given = 4; });
  const night = () => tv$(() => AE.seats.list.map(s => [s.uid, s.name, JSON.stringify(s.spec), s.sips, s.given, s.wins, s.ready ? 1 : 0].join(':')).join(' | '));
  const before = await night(); await tv.waitForTimeout(1600); // (the night is written down once a second)
  const t0 = Date.now(); await tv.reload();
  ok('After a reload the TV opens the same room (the code used to change, and every phone was stranded)', await waitFor(tv, c => window.AE && AE.state === 'lobby' && KIT.net.code === c && KIT.net.brokerUp, CODE, 30000), await tv.evaluate(() => window.KIT && KIT.net.code));
  ok('...with every seat as it was: names, bodies, sips, wins', (await night()) === before, (await night()) + '  WAS  ' + before);
  ok('...and says it is picking up where it left off', await waitFor(tv, () => /Picking up where you left off/.test(document.getElementById('ae-who').textContent) || AE.seats.list.filter(s => s.on).length === 6, null, 5000));
  const back = await timed(tv, () => AE.seats.list.filter(s => s.on).length === 6, null, 40000);
  ok('...the phones find the room again by themselves', back >= 0, (Date.now() - t0) + ' ms after the reload');
  ok('...each back on its own controls', (await Promise.all(phones.map(p => playing(p).then(v => v && waitFor(p, () => !!document.getElementById('zl') && /GRAB|THROW/.test(document.getElementById('scr').textContent), null, 10000))))).every(Boolean));
  ok('...the seat whose phone has not come back waits for it', await waitFor(tv, () => [...document.querySelectorAll('.ae-chip')].some(c => /GUS/.test(c.textContent) && /JOINING AGAIN|PHONE ASLEEP/.test(c.textContent)), null, 5000));
  await tv.screenshot({ path: 'tests/out/tv-after-reload.png' });
  ok('...and leaves the line-up when it never does', await waitFor(tv, () => AE.seats.list.length === 6 && !AE.seats.list.some(s => s.name === 'GUS'), null, 35000));

  // ----- a game that has to be stopped; a phone that drops in the middle of one -----
  await tv$(() => AE.go('bluelights'));
  ok('A game starts for the six who are left', await waitFor(tv, () => AE.state === 'game' && AE.game && AE.game.def.id === 'bluelights', null, 20000));
  { const c5 = phones[5].context(); await phones[5].close();
    ok('A phone that drops mid-game is named on the TV', await waitFor(tv, () => AE.seats.list[5].on === false && /FINN<\/b>.s phone dropped/.test(document.getElementById('ae-toast').innerHTML), null, 8000), await tv$(() => document.getElementById('ae-toast').innerHTML));
    phones[5] = await open('phone6', phoneUrl, {}, c5);
    ok('...and again when it is back', await waitFor(tv, () => AE.seats.list[5].on && /FINN<\/b> is back/.test(document.getElementById('ae-toast').innerHTML), null, 10000)); }
  await tv.keyboard.press('KeyQ');
  ok('Q on the TV asks before it stops a game', await waitFor(tv, () => /Press <b>Q<\/b> again/.test(document.getElementById('ae-toast').innerHTML), null, 3000) && await tv$(() => AE.state === 'game'));
  await tv.keyboard.press('KeyQ');
  ok('Q again stops it: back to the menu, no drinks card', await waitFor(tv, () => AE.state === 'menu' && !AE.game && !!AE.picker, null, 6000));
  ok('...and the phones are back on the menu too', await waitFor(phones[0], () => /Pick the game/.test(document.getElementById('scr').textContent), null, 6000) && await waitFor(phones[1], () => /is picking/.test(document.getElementById('scr').textContent), null, 6000));
  // ----- Esc on the host computer -----
  await tv$(() => AE.go('bluelights')); await waitFor(tv, () => AE.state === 'game' && AE.game && AE.game.phase === 'run', null, 20000);
  await tv$(() => addEventListener('keydown', e => { if (e.code === 'Escape') window.__escX = AE.game && AE.game.camX; }, { capture: true, once: true })); // (where the game was at the press itself: a slow machine's next picture comes long after)
  await tv.keyboard.press('Escape');
  ok('Esc on the computer pauses the game and asks: keep playing, or exit to the menu', await waitFor(tv, () => AE.asking && getComputedStyle(document.getElementById('ae-exit')).display !== 'none' && /KEEP PLAYING/.test(document.getElementById('ae-exit').textContent) && document.activeElement.textContent === 'EXIT TO MENU', null, 3000));
  { const x1 = await tv$(() => window.__escX); await sleep(1200); const x2 = await tv$(() => AE.game.camX), told = await waitFor(phones[0], () => document.body.classList.contains('held') && /Esc/.test(document.getElementById('pholdwhy').textContent), null, 8000); ok('...the game stands still and every phone says PAUSED', x2 === x1 && told, `${x1} -> ${x2}, phone told: ${!!told}`);
    await tv.setViewportSize({ width: 1200, height: 700 }); await sleep(400); await tv.screenshot({ path: 'tests/out/tv-exit.png' }); await tv.setViewportSize({ width: 1280, height: 720 });
    await tv.keyboard.press('Escape'); ok('Esc again goes on where it was', await waitFor(tv, x => !AE.asking && AE.state === 'game' && AE.game.camX > x + 0.5, x1, 8000) && await waitFor(phones[0], () => !document.body.classList.contains('held'), null, 4000)); }
  await tv.keyboard.press('Escape'); await waitFor(tv, () => AE.asking, null, 3000); await tv.keyboard.press('ArrowLeft'); const stay = await tv$(() => document.activeElement.textContent); await tv.keyboard.press('ArrowRight'); await tv.keyboard.press('Enter');
  ok('The arrows and Enter pick, and EXIT TO MENU leaves the game: the menu, no drinks card', stay === 'KEEP PLAYING' && await waitFor(tv, () => AE.state === 'menu' && !AE.game && !AE.asking && !!AE.picker, null, 6000), stay);
  await tv$(() => AE.gauntlet(['mower', 'orbit'])); await waitFor(tv, () => AE.state === 'story', null, 15000); await tv.keyboard.press('Escape');
  await tv.locator('#ae-exit [data-x=skip]').click(); ok('In a gauntlet the card can also skip one game', await waitFor(tv, () => AE.state === 'story' && AE.gaunt && AE.gaunt.i === 1, null, 15000));
  await tv.keyboard.press('Escape'); await tv.locator('#ae-exit [data-x=out]').click(); ok('...and EXIT TO MENU ends the whole run', await waitFor(tv, () => AE.state === 'menu' && !AE.gaunt, null, 6000));
  await tv.keyboard.press('Escape'); await tv.locator('#ae-exit [data-x=stay]').click(); ok('In the menu Esc asks about the line-up, and STAY stays', await tv$(() => AE.state === 'menu' && !AE.asking));
  await tv.keyboard.press('KeyG');
  ok('G on the TV steps through the graphics settings', await waitFor(tv, () => /Graphics: <b>(AUTO|LOW|MEDIUM|HIGH)<\/b>/.test(document.getElementById('ae-toast').innerHTML), null, 3000), await tv$(() => KIT.quality.pick));

  // ----- the join link, for friends who cannot scan the code off the screen (they watch it over a screen share) -----
  await tv.context().grantPermissions(['clipboard-read', 'clipboard-write']); await tv.keyboard.press('KeyL');
  ok('L on the TV copies the join link, to paste in the chat', await waitFor(tv, () => /Join link <b>copied<\/b>/.test(document.getElementById('ae-toast').innerHTML), null, 4000) && await tv$(async () => (await navigator.clipboard.readText()) === KIT.net.padLink()), await tv$(() => document.getElementById('ae-toast').innerHTML));

  // ----- the TV's window is hidden or covered in the middle of a game (the call on top of it, another tab): the game waits -----
  const sight = (frames, clock, hidden) => tv$(([f, c, h]) => window.__sight(f, c, h), [frames, clock, hidden]);
  await tv$(() => AE.go('bluelights'));
  await waitFor(tv, () => AE.state === 'game' && AE.game && AE.game.def.id === 'bluelights' && AE.game.phase === 'run', null, 20000);
  { const six = phones.slice(0, 6), held = on => Promise.all(six.map(p => waitFor(p, on => document.body.classList.contains('held') === on && (getComputedStyle(document.getElementById('phold')).display !== 'none') === on, on, 8000))).then(a => a.every(Boolean));
    await sight(false, false, true);
    ok('The TV\'s window hidden in the middle of a game: every phone says PAUSED over its buttons, and why', await held(true) && await waitFor(phones[0], () => /big screen is not showing/.test(document.getElementById('pholdwhy').textContent), null, 2000));
    await phones[0].screenshot({ path: 'tests/out/phone-paused.png' }); await phones[3].screenshot({ path: 'tests/out/phone-paused-upright.png' });
    const x1 = await tv$(() => AE.game.camX); await sleep(2500); const x2 = await tv$(() => AE.game.camX);
    ok('...and the game waits for the picture (it used to play on blind)', x2 === x1 && await tv$(() => AE.state === 'game' && AE.game.phase === 'run'), `${x1} -> ${x2}`);
    await phones[1].reload();
    ok('...a phone that joins again meanwhile is told too', await playing(phones[1]) && await waitFor(phones[1], () => document.body.classList.contains('held'), null, 6000));
    await sight(true, true, false);
    ok('The window is back: the game goes on, and the TV says it was paused', await waitFor(tv, x => AE.game && AE.game.camX > x + 0.5, x2, 6000) && /Paused while this window was hidden/.test(await tv$(() => document.getElementById('ae-toast').innerHTML)), await tv$(() => document.getElementById('ae-toast').innerHTML));
    ok('...and the phones get their buttons back', await held(false));
    // covered or minimised without the page being called hidden: no frames, the clock ticking as ever
    await sight(false, true, false); const x3 = await tv$(() => AE.game.camX);
    ok('A window that stops drawing without being called hidden: three seconds with no picture pause the game too', await held(true) && await tv$(() => AE.dark));
    await sleep(1200); const x4 = await tv$(() => AE.game.camX), x5 = (await sleep(1200), await tv$(() => AE.game.camX));
    ok('...the game waits there', x5 === x4, `${x3} -> ${x4} -> ${x5}`);
    await sight(true, true, false);
    ok('...and goes on when the picture is back', await waitFor(tv, x => AE.game && AE.game.camX > x + 0.5 && !AE.dark, x5, 6000) && await held(false)); }

  // ----- the drinks card and a phone that is asleep -----
  await waitFor(tv, () => AE.state === 'game' && AE.game && AE.game.def.id === 'bluelights', null, 20000);
  { const c4 = phones[4].context(); await phones[4].close(); await c4.close(); // EDIE's phone is gone, and she is owed two sips to hand out
    await waitFor(tv, () => AE.seats.list[4].on === false, null, 9000);
    await tv$(() => { const G = AE.game, L = AE.seats.list; G.results = [{ id: L[4].uid, take: 0, give: 2, win: true, note: 'asleep' }, { id: L[0].uid, take: 1, give: 1, note: 'awake' }]; G.headline = 'A test card'; G.done = true; });
    ok('A drinks card opens with sips to hand out', await waitFor(tv, () => AE.state === 'drinks' && AE.card && AE.card.phase === 'give', null, 8000) && await waitFor(phones[0], () => /Hand out 1 sip/.test(document.getElementById('scr').textContent), null, 6000));
    // (behind a hidden window the card's clock ran at a tenth of its speed: the page's clock ticks once a second there)
    await tv$(() => { AE.card.t = 9; }); await sight(false, false, true); const took = await timed(tv, () => AE.card.t <= 6, null, 15000); await sight(true, true, false);
    ok('The drinks card keeps time while the TV\'s window is hidden: 3 seconds off its clock take about 3 seconds, not 30', took >= 2000 && took < 6500, took + ' ms'); await tv$(() => { AE.card.t = 9; });
    await phones[0].locator('.opts button[data-id^="to:"]').first().click();
    const moved = await timed(tv, () => AE.card && AE.card.phase === 'tally', null, 5000);
    ok('The card does not sit out its clock for a phone that is asleep: once everyone awake has handed out, it moves on', moved >= 0 && moved < 3000 * SLOW, moved + ' ms');
    ok('...and the sleeper\'s sips still go round', await tv$(() => AE.card.rows.reduce((a, r) => a + r.got, 0) === 3), await tv$(() => JSON.stringify(AE.card.rows.map(r => [r.take, r.got, r.left])))); }
  ok('No page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
} catch (e) { ok('Test ran to the end', false, e.message.split('\n')[0]); try { await tv.screenshot({ path: 'tests/out/net-fail.png' }); } catch { } }
finally { await browser.close(); http.close(); turn.close(); peer.kill(); if (peer2) peer2.kill(); }
const pass = results.filter(Boolean).length;
console.log(`\n${pass}/${results.length} connection checks passed`);
process.exit(pass === results.length ? 0 : 1);
