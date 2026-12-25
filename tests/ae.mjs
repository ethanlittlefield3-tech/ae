// ---------- headless test: a whole night of AE. One TV, seven phones, the line-up, all three games, the drinks card ----------
// The TV page hosts a room on a local PeerJS broker; seven phone pages (each its own browser profile) join from the
// pad link, build their bodies and play. Usage: npm test (or node tests/ae.mjs after npm run build).
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { serve } from '../tools/serve.mjs';
const require = createRequire(import.meta.url);
let playwright; try { playwright = require('playwright'); } catch { playwright = await import('playwright'); }
const { chromium, devices } = playwright;

const PORT = +(process.env.AE_PORT || 8097), PEER = +(process.env.AE_PEER || 9002), CODE = 'AETST', NET = `nosplash=1&nofs=1&peerhost=127.0.0.1&peerport=${PEER}&turn=off`;
const SLOW = Math.max(1, +process.env.TEST_SLOW || 1), FPS = +process.env.AE_FPS || 0, NAMES = ['ANNA', 'BO', 'CAZ', 'DEX', 'EDIE', 'FINN', 'GUS'];
mkdirSync('tests/out', { recursive: true });
// ----- which sections of the night this run plays -----
// All of them, unless told otherwise. AE_SHARD=2/6 plays the second sixth: GitHub plays the six sixths side by side,
// each on its own machine, so an update is live in a fraction of the time one long night takes. AE_ONLY=mower,orbit
// plays only those sections, for when one game is being worked on. Every run sits the seven phones down and opens the
// menu first; a section then starts from the menu, or from whatever drinks card the section before it left up.
// COST is each section's seconds on a quiet machine (the test prints them as it goes: put a new section's in). The
// parts are cut so that they take about as long: the longest section first, each to the part with the least so far.
const COST = { lobby: 7, menu: 3, gauntlet: 2, kinds: 8, bluelights: 84, alley: 40, bear: 29, fishing: 57, blackfriday: 77, queso: 24, sobriety: 115, van: 22, robot: 52, pallbearers: 18, highjack: 71, narc: 33, strungout: 29, russian: 35, gorilla: 27, battle: 22, prophunt: 37, liquid: 52, trench: 27, pixel: 19, buzzkill: 19, abduction: 30, surgeon: 26, wedding: 28, godseye: 14, mech: 40, basement: 36, nightshift: 65, sub: 47, moonheist: 50, grampa: 72, trainjob: 57, snowglobe: 21, mower: 22, dronestrike: 18, chasecam: 36, orbit: 18, minigolf: 20, parachute: 11, shapeup: 16, badtrip: 27, standoff: 21, kaiju: 20, zombieprom: 20, babysitter: 36, nobody: 37, broke: 12, random: 37, flow: 15, late: 5, twice: 11, fit: 60 };
const [SHARD, SHARDS] = (process.env.AE_SHARD || '1/1').split('/').map(Number), ONLY = (process.env.AE_ONLY || '').split(',').filter(Boolean);
// A name that is no section would play nothing and say it passed (CUT THE RED ONE's checks, for one, are in bluelights).
{ const no = ONLY.filter(id => !(id in COST));
  if (no.length) { console.error(`tests/ae.mjs: AE_ONLY names no section: ${no.join(', ')}. The sections: ${Object.keys(COST).join(' ')} (CUT THE RED ONE is played in bluelights)`); process.exit(2); }
  if (!(SHARDS >= 1 && SHARD >= 1 && SHARD <= SHARDS)) { console.error(`tests/ae.mjs: AE_SHARD=${process.env.AE_SHARD} is no part of the night (2/6 is the second sixth)`); process.exit(2); } }
const mine = (() => {
  const load = Array(SHARDS).fill(0), at = {};
  for (const id of Object.keys(COST).sort((a, b) => COST[b] - COST[a] || (a < b ? -1 : 1))) { const k = load.indexOf(Math.min(...load)); at[id] = k + 1; load[k] += COST[id]; }
  return id => ONLY.length ? ONLY.includes(id) : at[id] === SHARD;
})();
let secId = null, secT = Date.now();
const failedIn = new Set(), done = new Set(), played = []; // (sections with a failed check, sections played to their end, and all of them in the order they were begun)
const lap = () => { if (secId) done.add(secId); if (secId) console.log(`      [${secId}: ${Math.round((Date.now() - secT) / 1000)} s]`); secId = null; secT = Date.now(); };
const section = id => { lap(); if (!(id in COST)) throw new Error('tests/ae.mjs: section ' + id + ' has no line in COST'); if (mine(id)) { secId = id; played.push(id); } return !!secId; };
const peer = spawn(process.execPath, ['tools/peerserver.cjs'], { stdio: 'ignore', env: { ...process.env, PORT: String(PEER) } });
const http = serve(process.env.AE_DIST || 'dist', PORT); // (AE_DIST: a copy of the build, so that a long run is not disturbed by the next build)
await new Promise(r => setTimeout(r, 800));

// What the whole night is asked at its end, and also when a crash ends it early: the errors may be an earlier section's.
let ended = false;
async function endChecks() {
  if (ended) return; ended = true; secId = null;
  ok('No page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  // the shell catches what a game throws, so that the night goes on: here it still counts as a failure (but for the errors the test made itself)
  const threw = await tv$(() => Array.isArray(AE.threw) ? AE.threw.filter(x => !/^test: /.test(x.msg)).map(x => `${x.game} (${x.where}): ${x.msg}`) : ['AE.threw is missing']).catch(e => [String(e)]);
  ok('No game threw an error', threw.length === 0, threw.slice(0, 3).join(' | '));
}
const results = []; const ok = (name, pass, info = '') => { results.push(!!pass); if (!pass) failedIn.add(secId || ''); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  (' + info + ')' : ''}`); };
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];
async function open(name, url, ctxOpts = {}, ctx = null) {
  ctx = ctx || await browser.newContext({ viewport: { width: 1280, height: 720 }, ...ctxOpts });
  await ctx.addInitScript(() => { if (!localStorage.getItem('nk-quality-nk-ae')) localStorage.setItem('nk-quality-nk-ae', 'low'); });
  const page = await ctx.newPage(); page.on('pageerror', e => errors.push(`${name}: ${e.message} @ ${((e.stack || '').split('\n')[1] || '').trim().slice(0, 120)}`));
  if (name === 'tv' && FPS > 0) await page.addInitScript(ms => { const raf = requestAnimationFrame.bind(window); window.requestAnimationFrame = cb => setTimeout(() => raf(cb), ms); }, 1000 / FPS); // AE_FPS=4: a TV that draws as seldom as one on GitHub's slowest machines, to play their timing here
  await page.goto(url, { timeout: 60000 * SLOW }); return page;
}
const waitFor = async (page, fn, arg, ms = 30000) => { try { await page.waitForFunction(fn, arg, { timeout: ms * SLOW, polling: 100 }); return true; } catch { return false; } };
const tv$ = (fn, arg) => tv.evaluate(fn, arg);
// (when a tap cannot land, say what the phone was showing and what the TV was doing)
const tapOpt = async (p, id) => { try { await p.locator(`.opts button[data-id="${id}"]`).click({ timeout: 8000 * SLOW }); } catch (e) {
  const ph = await p.evaluate(() => [...document.querySelectorAll('.opts button')].map(b => b.dataset.id + (b.disabled ? ' (off)' : '')).join(', ') + ' | ' + (document.getElementById('scr')?.textContent || '').replace(/\s+/g, ' ').slice(0, 100)).catch(() => 'phone gone');
  const t = await tv.evaluate(() => `${AE.state}, picker ${AE.picker && AE.picker.name}`).catch(() => 'TV gone');
  e.message = `tapping ${id}: phone shows [${ph}], TV ${t}\n` + e.message; throw e; } };
const draws = () => tv$(() => KIT.renderer.info.render.calls);
// Words in the game's HUD that a couch can't read: every shown text under 13 px on a 1280x720 TV (font size times any
// scaling), as [px, words, the element's class].
const smallText = (min = 13) => tv$(min => {
  const out = [], hud = document.getElementById('ae-hud'), tw = document.createTreeWalker(hud, NodeFilter.SHOW_TEXT), k720 = 720 / innerHeight;
  while (tw.nextNode()) {
    const t = tw.currentNode, s = t.textContent.replace(/\s+/g, ' ').trim(); if (!s) continue; const el = t.parentElement;
    const fs = parseFloat(getComputedStyle(el).fontSize) * k720, cls = typeof el.className === 'string' ? el.className.split(' ')[0] : '';
    let o = 1, gone = false; for (let e = el; e && e !== document.body; e = e.parentElement) { const c = getComputedStyle(e); if (c.display === 'none' || c.visibility === 'hidden') { gone = true; break; } o *= +c.opacity; }
    const b = el.getBoundingClientRect();
    // words not on the screen at this moment will be at another (a speech bubble, a pop-up): their own size counts, since
    // GitHub's slow TV is caught at other moments than a quick one (RUSSIAN's and STANDOFF's narrators passed here and failed there)
    if (gone || o < 0.3 || b.width < 2 || b.height < 2 || b.bottom < 0 || b.top > innerHeight || b.right < 0 || b.left > innerWidth) { if (+fs.toFixed(1) < min) out.push([+fs.toFixed(1), s.slice(0, 30), cls, 'not shown now']); continue; }
    // (how much a transform shrinks it, from the transforms themselves: the box's size against offsetHeight, a whole number,
    // read 13 px words as 12.9 and turned a tilt into a shrink)
    let k = 1; for (let e = el; e && e !== document.body; e = e.parentElement) { const c = getComputedStyle(e); if (c.transform && c.transform !== 'none') { const m = new DOMMatrixReadOnly(c.transform); k *= Math.min(Math.hypot(m.a, m.b), Math.hypot(m.c, m.d)); } if (c.scale && c.scale !== 'none') k *= Math.min(...c.scale.split(' ').map(Number)); }
    const px = +(fs * k).toFixed(1); // (to a tenth: a tilt's matrix makes 13 px into 12.9999)
    if (px < min) out.push([px, s.slice(0, 30), cls]);
  }
  return out;
}, min);
// The smallest players' name tag on the TV now, as the height of its letters in px of a 720-line picture (the words fill
// about 0.6 of a tag's height): only tags that are shown, in front of the camera and on the screen.
const tagPx = () => tv$(() => {
  const G = AE.game, cam = G && G.camera, c = document.querySelector('canvas'), H = c.clientHeight, out = []; if (!cam) return null;
  const V = cam.position.clone(), U = V.clone(), S = V.clone(), up = V.clone().setFromMatrixColumn(cam.matrixWorld, 1).normalize();
  G.scene.traverse(o => { if (!o.isSprite || !o.userData.aeTag) return; let v = o.visible; for (let p = o.parent; v && p; p = p.parent) v = p.visible; if (!v || !o.parent) return;
    o.getWorldPosition(V); o.getWorldScale(S); U.copy(V).addScaledVector(up, S.y); V.project(cam); U.project(cam);
    if (V.z > 1 || V.z < -1 || Math.abs(V.x) > 1 || Math.abs(V.y) > 1) return; out.push(Math.abs(U.y - V.y) * 0.5 * H * 0.6 * 720 / H); });
  return out.length ? Math.min(...out) : null;
});
let tv, phones = [];

try {
  tv = await open('tv', `http://127.0.0.1:${PORT}/?${NET}&test=1&mute=1&code=${CODE}&stale=1500&grace=250&runs=1&round=24&bombs=2&fuse=60&seed=7&wins=1&sprints=2&len=900&rounds=1&casts=2&close=30&bfboss=999&climbs=1&vanlen=0.4&jobt=20&dist=1&sslegs=1&narct=240&ncvote=15&nccool=1&nctasks=2&rupick=40&rusqueeze=30&apes=2&apet=150&btt=300&btres=3&phrounds=2&phhunt=40&liqlen=900&liqlast=6&ncsab=1&pxt=150&bzr=1&bzt=60&abr=1&abt=120&surwob=0&surcases=2&rdshift=0&rdjolt=0&wclen=120&ger=1&get=120&smt=400&smdown=25&sgr=1&sgt=120&bfrounds=1&bfround=90&willrounds=2&bnights=1&bhunt=0&nsauto=0&nsbang=3&grlen=0.5&dfchase=30&dfbar=0.6&bct=300&mwt=120&dsr=1&dst=90&ccscenes=1&cclen=220&hgt=600&orr=1&ort=240&mgt=60&lpj=1&lpt=120&lpbirds=0&surounds=2&bttrips=2&bttime=150&sotalk=30&sodraw=30&kjr=1&kjt=150&zpr=2&zpt=600&zpcrown=999&bsr=1&bst=90&nbpat=6&nbt=200`);
  ok('The TV opens a room and shows the line-up', await waitFor(tv, c => window.AE && AE.state === 'lobby' && KIT.net.code === c, CODE));
  ok('The line-up shows a QR code and the room code', await waitFor(tv, c => !!document.querySelector('#ae-q svg path') && document.getElementById('ae-code').textContent === c, CODE));
  const link = await tv$(() => KIT.net.padLink());
  ok('The QR code opens pad.html with the room code', /\/pad\.html\?room=AETST/.test(link), link);

  // ----- seven phones scan the code -----
  const phoneUrl = `http://127.0.0.1:${PORT}/pad.html?room=${CODE}&${NET}`;
  // (one at a time, so phone 1 is seat 1: the first to sit down is the captain)
  for (let i = 0; i < 7; i++) { phones.push(await open('phone' + (i + 1), phoneUrl, i % 2 ? devices['iPhone 13'] : devices['Pixel 7 landscape'])); await waitFor(tv, n => AE.seats.list.length === n, i + 1); }
  ok('Seven phones sit down', await waitFor(tv, () => AE.seats.list.length === 7));
  ok('Every phone gets the body builder', (await Promise.all(phones.map(p => waitFor(p, () => !!document.querySelector('.frow[data-r="head"]') && !!document.querySelector('[data-go]'))))).every(Boolean));
  const eighth = await open('phone8', phoneUrl, devices['iPhone 13']);
  ok('An eighth phone is told the house is full', await waitFor(eighth, () => /full house/i.test(document.getElementById('pjerr').textContent)));
  await eighth.context().close();

  // each phone types a name; phone 1 also changes its head and colour
  for (let i = 0; i < 7; i++) await phones[i].locator('#fname').fill(NAMES[i]);
  const before = await tv$(() => ({ ...AE.seats.list[0].spec }));
  await phones[0].locator('.frow[data-r="head"] button[data-d="1"]').click(); await phones[0].locator('.fcols button[data-c="4"]').click();
  ok('A name typed on the phone shows on the TV', await waitFor(tv, n => AE.seats.list.map(s => s.name).join() === n.join() && [...document.querySelectorAll('.ae-chip .nm')].some(e => e.textContent === 'ANNA'), NAMES));
  ok('Changing head and colour on the phone rebuilds the body on the TV', await waitFor(tv, b => { const s = AE.seats.list[0]; return s.spec.head === (b.head + 1) % AE.parts.heads && s.spec.color === 4 && s.ch && s.ch.spec.head === s.spec.head; }, before));
  // phone 4 draws its own face with a finger (real touches, as a phone sends them): a smile, then two eyes, each a tap
  await phones[3].locator('[data-draw]').click();
  ok('DRAW YOUR FACE opens a plate to draw on', await waitFor(phones[3], () => !!document.querySelector('.dcan')));
  { const b = await phones[3].locator('.dcan').boundingBox(), cdp = await phones[3].context().newCDPSession(phones[3]), at = (u, v) => ({ x: b.x + u * b.width, y: b.y + v * b.height });
    const smile = [[0.28, 0.6], [0.38, 0.69], [0.5, 0.72], [0.62, 0.69], [0.72, 0.6]].map(([u, v]) => at(u, v));
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [smile[0]] });
    for (const p of smile.slice(1)) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [p] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    for (const [u, v] of [[0.36, 0.36], [0.64, 0.36]]) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at(u, v)] }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
    await cdp.detach(); }
  await phones[3].screenshot({ path: 'tests/out/phone-face-pad.png' });
  await phones[3].locator('[data-use]').click();
  ok('USE THIS FACE puts the drawing on the TV: the Your drawing head, three strokes', await waitFor(tv, () => { const s = AE.seats.list[3]; return s.spec.head === AE.parts.face && !!s.spec.face && s.spec.face.split('.').length === 3 && s.ch && s.ch.spec.face === s.spec.face; }), await tv$(() => JSON.stringify(AE.seats.list[3].spec).slice(0, 160)));
  ok('...on a paper plate with the picture on it (one picture a body)', await tv$(() => { let n = 0; AE.seats.list[3].ch.root.traverse(o => { if (o.isMesh && o.material.map && o.material.map.isCanvasTexture) n++; }); return n === 1; }));
  ok('The phone keeps its body and its face for next time', await phones[3].evaluate(() => { const b = JSON.parse(localStorage.getItem('ae-body') || 'null'); return !!b && b.head === 12 && typeof b.face === 'string' && b.face.split('.').length === 3; }));
  ok('...under a key of its own: the name and colour the other studio games share hold no body, and no colour of AE\'s', await phones[3].evaluate(() => { const m = JSON.parse(localStorage.getItem('nk-me') || '{}'); return !('body' in m) && !('color' in m) && typeof m.name === 'string'; }), await phones[3].evaluate(() => localStorage.getItem('nk-me')));
  ok('Back on the form, the head row says Your drawing', await waitFor(phones[3], () => /Your drawing/.test((document.querySelector('.frow[data-r="head"] b') || {}).textContent || '')));
  { const was = await tv$(() => JSON.stringify(AE.seats.list[2].spec)); await phones[2].locator('[data-draw]').click(); // a phone held sideways: the plate beside the buttons
    ok('The plate fits a phone held sideways, and BACK leaves the body as it was', await waitFor(phones[2], () => { const c = document.querySelector('.dcan'), u = document.querySelector('[data-use]'); if (!c || !u) return false; const a = c.getBoundingClientRect(), b = u.getBoundingClientRect(); return a.width > 200 && a.bottom <= innerHeight + 1 && b.bottom <= innerHeight + 1 && b.left >= a.right; })
      && (await phones[2].screenshot({ path: 'tests/out/phone-face-pad-landscape.png' }), await phones[2].locator('[data-back]').click(), await waitFor(phones[2], () => !!document.querySelector('[data-go]'))) && await tv$(w => JSON.stringify(AE.seats.list[2].spec) === w, was)); }
  await phones[2].locator('[data-rand]').click();
  await phones[0].screenshot({ path: 'tests/out/phone-maker-landscape.png' }); await phones[1].screenshot({ path: 'tests/out/phone-maker-portrait.png' });
  for (const p of phones) await p.locator('[data-go]').click();
  ok('READY on every phone readies every seat', await waitFor(tv, () => AE.seats.list.every(s => s.ready)));
  ok('The TV says who starts the night', await waitFor(tv, () => /ANNA/.test(document.getElementById('ae-who').textContent)));
  await tv.waitForTimeout(600); await tv.screenshot({ path: 'tests/out/tv-lineup.png' });
  ok('Only the captain gets START', await waitFor(phones[0], () => !!document.querySelector('.opts button[data-id="start"]')) && !(await phones[1].locator('.opts button[data-id="start"]').count()));
  ok('The line-up draws in under 150 draw calls', (await draws()) < 150, await draws());
  const holdB = async (ph, i = 0, id = 20) => { const b = ph.locator(`.bigb[data-i="${i}"]`); await b.dispatchEvent('pointerdown', { pointerId: id, pointerType: 'touch', bubbles: true }); await ph.waitForTimeout(200); await ph.evaluate(id => dispatchEvent(new PointerEvent('pointerup', { pointerId: id, pointerType: 'touch', bubbles: true })), id); };
  // A tap on a phone's big button. The press waits for the button to show up, but not for half a minute, and a button
  // that never comes does not end the whole run: the check that follows says what went wrong. The release never waits:
  // when the press itself changed the phone's screen the button is gone, and the release goes to the page, which is
  // what a thumb lifting off the glass does. (Waiting there for a button to come back made checks start seconds late.)
  // A tap also waits for the TV's picture: while the TV has none (GitHub's slowest machines go three seconds without a
  // frame a few times a night) the game waits and every phone says so over its buttons, so no thumb could have pressed
  // one, and a press sent then is not counted. The test taps the button under that sign, which a thumb cannot.
  const tapB = async (ph, i = 0, id = 20) => {
    const sel = `.bigb[data-i="${i}"]`, ev = { pointerId: id, pointerType: 'touch', bubbles: true };
    await tv.waitForFunction(() => !(window.AE && AE.dark), null, { timeout: 8000 * SLOW, polling: 50 }).catch(() => { });
    try { await ph.locator(sel).dispatchEvent('pointerdown', ev, { timeout: 10000 * SLOW }); } catch { return false; }
    await ph.evaluate(([sel, ev]) => { (document.querySelector(sel) || window).dispatchEvent(new PointerEvent('pointerup', ev)); }, [sel, ev]).catch(() => { });
    return true;
  };
  // On to the next game: NEXT on the drinks card of the game before, the pick on the menu, the story card, GO. A section
  // that is the first of its run starts from the menu, where there is no card to leave.
  const tally = async () => await tv$(() => AE.state) === 'drinks' && await waitFor(tv, () => AE.card && AE.card.phase === 'tally', null, 12000);
  const play = async id => {
    if (await tv$(() => AE.state) !== 'menu') { await tally(); const was = await tv$(() => AE.seats.list.indexOf(AE.picker)); await tapOpt(phones[was], 'next'); await waitFor(tv, () => AE.state === 'menu'); }
    const pk = await tv$(() => AE.seats.list.indexOf(AE.picker)); await waitFor(phones[pk], g => !!document.querySelector(`.opts button[data-id="${g}"]`), id); await tapOpt(phones[pk], id);
    await waitFor(tv, () => AE.state === 'story'); await waitFor(phones[pk], () => !!document.querySelector('.opts button[data-id="go"]'));
    await tapOpt(phones[pk], 'go').catch(async e => { if (await tv$(() => AE.state) !== 'game') throw e; }); // (a card on a slow machine may have started the game by itself)
  };
  const holdOn = async (ph, i, id) => { await ph.locator(`.bigb[data-i="${i}"]`).dispatchEvent('pointerdown', { pointerId: id, pointerType: 'touch', bubbles: true }); };
  const letGo = async (ph, id) => { await ph.evaluate(id => dispatchEvent(new PointerEvent('pointerup', { pointerId: id, pointerType: 'touch', bubbles: true })), id); };
  // ----- the lobby playground -----
  if (section('lobby')) {
  ok('Ready players are loose on the stage (the playground)', await waitFor(tv, () => AE.pg && AE.pg.count === 7, null, 20000));
  ok('Their phones get a stick with GRAB and SMACK', await waitFor(phones[1], () => /GRAB/.test(document.getElementById('scr').textContent) && /SMACK/.test(document.getElementById('scr').textContent)));
  await tv$(() => AE.pg.place(AE.seats.list[1], -2.0, -0.65, 0)); await tv.waitForTimeout(400); // open floor between the rows of props, away from the crowd
  { const x0 = await tv$(() => AE.pg.feet(AE.seats.list[1]).x), za = await phones[1].locator('#zl').boundingBox(), ax = za.x + za.width / 2, ay = za.y + za.height / 2;
    await phones[1].mouse.move(ax, ay); await phones[1].mouse.down(); await phones[1].mouse.move(ax + 60, ay, { steps: 4 });
    ok('The stick walks them around', await waitFor(tv, a => AE.pg.feet(AE.seats.list[1]).x > a + 0.5, x0, 10000), JSON.stringify([x0, await tv$(() => [AE.pg.feet(AE.seats.list[1]), AE.seats.ctl(AE.seats.list[1]).x, AE.seats.list[1].ui && AE.seats.list[1].ui.kind])])); await phones[1].mouse.up(); }
  await tv$(() => { AE.pg.place(AE.seats.list[1], -2.3, 1.8, 0); const s = AE.seats.list[2], p = AE.pg.props[3]; AE.pg.place(s, 1.6, 0.2, Math.PI); const f = AE.pg.feet(s); p.body.setTranslation({ x: f.x, y: 0.3, z: f.z - 0.75 }, true); p.body.setAngvel({ x: 0, y: 0, z: 0 }, true); p.body.setLinvel({ x: 0, y: 0, z: 0 }, true); });
  await tapB(phones[2], 0, 31);
  if (!await waitFor(tv, () => !!AE.pg.holding(AE.seats.list[2]), null, 3000)) { await tv$(() => { const s = AE.seats.list[2], p = AE.pg.props[3], f = AE.pg.feet(s); p.body.setTranslation({ x: f.x, y: 0.3, z: f.z - 0.75 }, true); p.body.setLinvel({ x: 0, y: 0, z: 0 }, true); }); await tapB(phones[2], 0, 33); } // one retry: a headless frame can miss the tap
  ok('GRAB picks up the thing in front', await waitFor(tv, () => !!AE.pg.holding(AE.seats.list[2]), null, 8000));
  ok('...and the button turns into THROW', await waitFor(phones[2], () => /THROW/.test(document.getElementById('scr').textContent), null, 8000));
  { const z0 = await tv$(() => AE.pg.feet(AE.seats.list[2]).z), za = await phones[2].locator('#zl').boundingBox(), ax = za.x + za.width / 2, ay = za.y + za.height / 2;
    await phones[2].mouse.move(ax, ay); await phones[2].mouse.down(); await phones[2].mouse.move(ax, ay - 60, { steps: 4 });
    ok('You can walk while carrying something', await waitFor(tv, z0 => AE.pg.feet(AE.seats.list[2]).z < z0 - 0.5 && !!AE.pg.holding(AE.seats.list[2]), z0, 8000)); await phones[2].mouse.up(); }
  await tv$(() => AE.pg.place(AE.seats.list[2], 1.6, 0.2, Math.PI)); await tv.waitForTimeout(400);
  { const za = await phones[2].locator('#zl').boundingBox(), ax = za.x + za.width / 2, ay = za.y + za.height / 2; // a thumb on the stick the whole time
  await phones[2].mouse.move(ax, ay); await phones[2].mouse.down(); await phones[2].mouse.move(ax + 60, ay, { steps: 4 });
  await tapB(phones[2], 0, 32);
  if (!await waitFor(tv, () => !AE.pg.holding(AE.seats.list[2]), null, 3000)) await tapB(phones[2], 0, 34); // one retry, as for GRAB
  ok('THROW sends it flying', await waitFor(tv, () => !AE.pg.holding(AE.seats.list[2]) && AE.pg.props.some(p => p.thrown > 0 || Math.hypot(p.body.linvel().x, p.body.linvel().z) > 2 || AE.seats.list.some(s => AE.pg.tumbling(s))), null, 8000));
  ok('A thumb held on the stick keeps steering when the button changes', await waitFor(phones[2], () => /GRAB/.test(document.getElementById('scr').textContent), null, 6000) && await waitFor(tv, () => AE.seats.ctl(AE.seats.list[2]).x > 0.3, null, 3000), await tv$(() => AE.seats.ctl(AE.seats.list[2]).x));
  await phones[2].mouse.up(); }
  await tv$(() => { AE.pg.place(AE.seats.list[4], 3, -1.5, 0); AE.pg.place(AE.seats.list[5], 3, -0.7, Math.PI); });
  await tapB(phones[4], 1, 33);
  ok('SMACK knocks over whoever is in front', await waitFor(tv, () => AE.pg.tumbling(AE.seats.list[5]), null, 8000));
  ok('The playground draws in under 150 draw calls', (await draws()) < 150, await draws());

  // a phone that drops and scans again gets its own seat back
  const ctx3 = phones[3].context(); await phones[3].close();
  ok('A phone that drops is marked asleep, and keeps its seat', await waitFor(tv, () => AE.seats.list.length === 7 && AE.seats.list[3].on === false));
  phones[3] = await open('phone4', phoneUrl, {}, ctx3);
  ok('The same phone joining again gets its seat and its body back', await waitFor(tv, () => AE.seats.list.length === 7 && AE.seats.list[3].on && AE.seats.list[3].name === 'DEX' && AE.seats.list[3].ready));
  }

  // ----- the menu -----
  await tapOpt(phones[0], 'start');
  ok('START opens the game menu, and the captain picks first', await waitFor(tv, () => AE.state === 'menu' && AE.picker && AE.picker.name === 'ANNA'));
  if (section('menu')) {
  ok('The picker\'s phone lists the games', await waitFor(phones[0], () => ['bluelights', 'mower', 'redone'].every(id => document.querySelector(`.opts button[data-id="${id}"]`))));
  ok('Everyone else is told who is picking', await waitFor(phones[4], () => /ANNA is picking/i.test(document.getElementById('scr').textContent)));
  await tapOpt(phones[0], '_drinks'); const dry = await waitFor(tv, () => AE.drinksOn === false && !document.getElementById('ae-dry').classList.contains('hide'));
  await waitFor(phones[0], () => /DRINKS: OFF/.test(document.getElementById('scr').textContent)); await tapOpt(phones[0], '_drinks');
  ok('The no-drinks switch turns drinks off and on again', dry && await waitFor(tv, () => AE.drinksOn === true));
  await tv.screenshot({ path: 'tests/out/tv-menu.png' }); await phones[0].screenshot({ path: 'tests/out/phone-menu.png' });

  // the picker's phone dies on the menu: the pick passes on, so the night never stalls
  const ctx0 = phones[0].context(); await phones[0].close();
  ok('If the picker\'s phone dies on the menu, someone else gets the pick', await waitFor(tv, () => AE.state === 'menu' && AE.picker && AE.picker.on && AE.picker.name !== 'ANNA'));
  const newPicker = await tv$(() => AE.seats.list.indexOf(AE.picker));
  ok('The new picker\'s phone gets the game list', newPicker > 0 && await waitFor(phones[newPicker], () => !!document.querySelector('.opts button[data-id="bluelights"]')));
  phones[0] = await open('phone1', phoneUrl, {}, ctx0);
  await waitFor(tv, () => AE.seats.list[0].on && AE.seats.list[0].ready); await tv$(() => AE.menu());
  await waitFor(tv, () => AE.picker && AE.picker.name === 'ANNA');
  }

  // ----- the gauntlet: a set built on the picker's phone runs game to game with no menu in between -----
  if (section('gauntlet')) {
  const scr = p => p.evaluate(() => document.getElementById('scr').textContent);
  await waitFor(phones[0], () => !!document.querySelector('.opts button[data-id="_gbuild"]')); await tapOpt(phones[0], '_gbuild');
  ok('BUILD A GAUNTLET turns the picker\'s phone into a list of games to tick', await waitFor(phones[0], () => /Gauntlet: 0 picked/i.test(document.getElementById('scr').textContent) && !!document.querySelector('.opts button[data-id="gb:redone"]')));
  await tapOpt(phones[0], 'gb:sobriety'); await waitFor(phones[0], () => /1 picked/.test(document.getElementById('scr').textContent)); await tapOpt(phones[0], 'gb:fishing');
  ok('Ticked games light up on the TV, in the order picked', await waitFor(tv, () => JSON.stringify(AE.build) === '["sobriety","fishing"]' && document.querySelectorAll('.ae-card.pick').length === 2), await tv$(() => JSON.stringify(AE.build)));
  await waitFor(phones[0], () => /START · 2 GAMES/.test(document.getElementById('scr').textContent)); await tapOpt(phones[0], '_ggo');
  ok('START runs the gauntlet: game 1 of 2 on the story card', await waitFor(tv, () => AE.state === 'story' && /GAUNTLET · GAME 1 OF 2/.test(document.getElementById('ae-kick').textContent) && document.getElementById('ae-title').textContent === 'FIELD SOBRIETY'));
  await waitFor(phones[0], () => !!document.querySelector('.opts button[data-id="_skip"]')); await tapOpt(phones[0], '_skip');
  ok('SKIP THIS ONE goes straight to the next game of the gauntlet', await waitFor(tv, () => AE.state === 'story' && /GAME 2 OF 2/.test(document.getElementById('ae-kick').textContent) && document.getElementById('ae-title').textContent === 'DYNAMITE FISHING'));
  await waitFor(phones[0], () => !!document.querySelector('.opts button[data-id="_gend"]')); await tapOpt(phones[0], '_gend');
  ok('END THE GAUNTLET goes to the champion card', await waitFor(tv, () => AE.state === 'drinks' && /Gauntlet/i.test(document.getElementById('ae-dh').textContent) && !AE.gaunt), await scr(phones[0]));
  await tv$(() => AE.menu()); await waitFor(tv, () => AE.state === 'menu' && AE.picker && AE.picker.name === 'ANNA');
  }

  // ----- the menu goes by kind; QUICK ONES, LENGTH and HIDE GAMES change what is offered (the TV remembers all three) -----
  if (section('kinds')) {
  await tally(); if (await tv$(() => AE.state) !== 'menu') await tv$(() => AE.menu());
  await waitFor(tv, () => AE.state === 'menu' && !!AE.picker);
  const pk = await tv$(() => AE.seats.list.indexOf(AE.picker)), P = phones[pk], scr = () => P.evaluate(() => document.getElementById('scr').textContent);
  const listed = () => P.evaluate(() => [...document.querySelectorAll('.opts button[data-id]')].map(b => b.dataset.id).filter(id => !id.startsWith('_')));
  const wall = () => tv$(() => [...document.querySelectorAll('#ae-cards .ae-card:not(.gaunt)')].map(c => c.dataset.g));
  const same = async () => { const [a, b, c] = [await listed(), await tv$(() => AE.shown), await wall()]; return JSON.stringify(a) === JSON.stringify(b) && JSON.stringify(b) === JSON.stringify(c); };
  const kindOf = await tv$(() => ({ ...AE.kindOf })), all = await tv$(() => AE.GAMES.length);
  ok('The picker\'s phone has a heading for each kind of game', await waitFor(P, () => document.querySelectorAll('.opts .ohead').length === 6), await P.evaluate(() => [...document.querySelectorAll('.opts .ohead')].map(h => h.textContent).join(' | ')));
  { const bad = await P.evaluate(k => { let cur = null; const bad = []; for (const e of document.querySelectorAll('.opts > *')) { if (e.dataset.h) cur = e.dataset.h.slice(3); else if (e.dataset.id && !e.dataset.id.startsWith('_') && k[e.dataset.id] !== cur) bad.push(e.dataset.id); } return bad; }, kindOf);
    ok('...every game sits under its own kind, and the phone, the TV\'s list and the wall agree on the order', !bad.length && (await listed()).length === all && await same(), bad.join(' ')); }
  ok('Each game on the phone says about how long it runs', await P.evaluate(() => [...document.querySelectorAll('.opts button[data-id]')].filter(b => !b.dataset.id.startsWith('_')).every(b => /^\d+(\.5)? min · /.test(b.querySelector('small')?.textContent || ''))));
  ok('The wall on the TV marks where each kind starts', await tv$(() => [...document.querySelectorAll('#ae-cards .ae-card .kflag')].map(f => f.closest('.ae-card').dataset.g).join(' ')) === await tv$(() => AE.kinds.map(k => AE.shown.find(id => AE.kindOf[id] === k.id)).join(' ')));
  await tv.screenshot({ path: 'tests/out/tv-menu-kinds.png' }); await P.screenshot({ path: 'tests/out/phone-menu-kinds.png' });
  // QUICK ONES
  await tapOpt(P, '_quick');
  ok('QUICK ONES leaves only the games of 2.5 minutes or less, on the phone and on the TV', await waitFor(tv, () => AE.quick && AE.shown.length >= 8 && AE.shown.length < AE.GAMES.length && AE.shown.every(id => AE.mins(id) <= 2.5)) && await waitFor(P, n => document.querySelectorAll('.opts button[data-id]:not([data-id^="_"])').length === n, await tv$(() => AE.shown.length), 6000) && await same() && /QUICK ONES: ON/.test(await scr()), await tv$(() => AE.shown.join(' ')));
  ok('...and RANDOM draws only from them', await tv$(() => JSON.stringify(AE.pool) === JSON.stringify(AE.shown)));
  await tapOpt(P, '_quick'); ok('QUICK ONES again: every game is back', await waitFor(tv, () => !AE.quick && AE.shown.length === AE.GAMES.length) && await waitFor(P, n => document.querySelectorAll('.opts button[data-id]:not([data-id^="_"])').length === n, all, 6000));
  // LENGTH
  await tapOpt(P, '_len');
  ok('LENGTH: a tap makes the games SHORT, and the TV says so', await waitFor(tv, () => AE.length === 'short' && /SHORT/.test(document.getElementById('ae-len').textContent) && !document.getElementById('ae-len').classList.contains('hide')) && await waitFor(P, () => /LENGTH: SHORT/.test(document.getElementById('scr').textContent), null, 6000));
  ok('A SHORT game gets its short switches; a game with no short version keeps its own; a switch in the TV\'s address still wins', await tv$(() => AE.optOf('nightshift', 'nslen', 300) === 200 && AE.optOf('russian', 'rutime', 420) === 420 && AE.optOf('babysitter', 'bsr', 3) === 1), await tv$(() => [AE.optOf('nightshift', 'nslen', 300), AE.optOf('russian', 'rutime', 420), AE.optOf('babysitter', 'bsr', 3)].join(' ')));
  { const m = await tv$(() => AE.mins('nightshift')); ok('...and the phone\'s minutes go down with it', m < 5 && await waitFor(P, m => (document.querySelector('.opts button[data-id="nightshift"] small')?.textContent || '').startsWith(m + ' min · '), m, 6000), m + ' · ' + await P.evaluate(() => document.querySelector('.opts button[data-id="nightshift"] small')?.textContent)); }
  await tapOpt(P, 'nightshift');
  ok('The story card says it is the short version', await waitFor(tv, () => AE.state === 'story' && /SHORT VERSION/.test(document.getElementById('ae-kick').textContent)), await tv$(() => document.getElementById('ae-kick').textContent));
  await waitFor(P, () => !!document.querySelector('.opts button[data-id="_back"]')); await tapOpt(P, '_back'); await waitFor(tv, () => AE.state === 'menu');
  await waitFor(P, () => !!document.querySelector('.opts button[data-id="_len"]')); await tapOpt(P, '_len');
  ok('LENGTH again: LONG', await waitFor(tv, () => AE.length === 'long' && AE.optOf('nightshift', 'nslen', 300) === 420 && /LONG/.test(document.getElementById('ae-len').textContent)) && await waitFor(P, () => /LENGTH: LONG/.test(document.getElementById('scr').textContent), null, 6000));
  await tapOpt(P, '_len'); ok('...and again: NORMAL, and the TV\'s flag goes away', await waitFor(tv, () => AE.length === 'normal' && AE.optOf('nightshift', 'nslen', 300) === 300 && document.getElementById('ae-len').classList.contains('hide')));
  // HIDE GAMES
  await waitFor(P, () => !!document.querySelector('.opts button[data-id="_hide"]')); await tapOpt(P, '_hide');
  ok('HIDE GAMES lists every game to tap', await waitFor(P, n => document.querySelectorAll('.opts button[data-id^="hd:"]').length === n, all, 6000));
  await tapOpt(P, 'hd:bear');
  ok('A tapped game is hidden: the TV marks it, the phone says so', await waitFor(tv, () => AE.hidden.includes('bear') && document.querySelector('#ae-cards .ae-card[data-g="bear"]')?.classList.contains('off')) && await waitFor(P, () => document.querySelector('.opts button[data-id="hd:bear"]')?.classList.contains('sel'), null, 6000));
  await tapOpt(P, '_hdone');
  ok('...and once DONE it is gone from the phone\'s list, the wall and RANDOM\'s draw', await waitFor(tv, () => AE.state === 'menu' && !AE.shown.includes('bear') && !AE.pool.includes('bear') && !document.querySelector('#ae-cards .ae-card[data-g="bear"]')) && await waitFor(P, () => !!document.querySelector('.opts button[data-id="_hide"]') && !document.querySelector('.opts button[data-id="bear"]'), null, 6000) && await same());
  ok('The TV remembers the hidden games for next time', await tv$(() => JSON.parse(localStorage.getItem('ae-hidden') || '[]').includes('bear')));
  await tapOpt(P, '_hide'); await waitFor(P, () => !!document.querySelector('.opts button[data-id="hd:redone"]'));
  await tv$(() => { for (const g of AE.GAMES) AE.hideTap(g.id); });
  ok('Three games always stay: their buttons cannot hide them', await tv$(() => AE.GAMES.length - AE.hidden.length) === 3 && await waitFor(P, () => document.querySelectorAll('.opts button[data-id^="hd:"]:disabled').length === 3, null, 6000), await tv$(() => AE.GAMES.length - AE.hidden.length));
  await tapOpt(P, '_hnone'); await waitFor(P, () => !!document.querySelector('.opts button[data-id="_hnone"]:disabled'), null, 6000); // (a tap on the old screen is dropped: wait for the new one)
  await tapOpt(P, '_hdone');
  ok('SHOW ALL brings every game back, and DONE goes back to the games', await waitFor(tv, () => AE.state === 'menu' && !AE.hidden.length && AE.shown.length === AE.GAMES.length && JSON.parse(localStorage.getItem('ae-hidden') || '[]').length === 0) && await waitFor(P, n => !!document.querySelector('.opts button[data-id="_hide"]') && !document.querySelector('.opts button[data-id^="hd:"]') && document.querySelectorAll('.opts button[data-id]:not([data-id^="_"])').length === n, all, 6000));
  await tv$(() => { localStorage.removeItem('ae-hidden'); localStorage.removeItem('ae-len'); localStorage.removeItem('ae-quick'); });
  }

  // ================= BLUE LIGHTS =================
  if (section('bluelights')) {
  await tapOpt(phones[0], 'bluelights');
  ok('Picking a game shows its story card', await waitFor(tv, () => AE.state === 'story' && document.getElementById('ae-title').textContent === 'BLUE LIGHTS'));
  await tapOpt(phones[0], 'go'); // (no picture first: on a slow machine one took 15 seconds, and the card had started the run by itself)
  ok('BLUE LIGHTS starts with all seven running', await waitFor(tv, () => AE.state === 'game' && AE.game.def.id === 'bluelights' && AE.game.R.length === 7 && AE.game.phase === 'run'));
  const blSafe = n => tv$(n => { if (AE.game && AE.game.R) for (const p of AE.game.R) p.safe = n; }, n); await blSafe(900); // (six phones lie still: nothing trips them until the checks that need a full pack are through)
  { const sm = await smallText(); ok("BLUE LIGHTS's words on the TV read from the couch: none under 13 px", !sm.length, JSON.stringify(sm)); }
  // (a comment slipped into the middle of the line that starts a run and cut the rest of it off: the first fence stood on the start line and hit the back four in the first half second)
  ok('The first fence stands well down the street, not on the start line', await waitFor(tv, () => AE.game.obs.length > 0, null, 5000) && await tv$(() => Math.min(...AE.game.obs.map(o => o.x), ...AE.game.items.map(o => o.x)) >= 23.9), await tv$(() => 'first fence at ' + Math.min(...AE.game.obs.map(o => o.x)).toFixed(1) + ' m'));
  ok('Every phone gets a stick and a JUMP button', (await Promise.all(phones.map(p => waitFor(p, () => !!document.getElementById('zl') && /JUMP/.test(document.querySelector('.bigb').textContent))))).every(Boolean));
  { // a phone drops mid-game and joins again: same seat, and the game's screen comes back
    const c6 = phones[6].context(); await phones[6].close();
    ok('A phone that drops mid-game is marked asleep', await waitFor(tv, () => AE.seats.list[6].on === false && AE.state === 'game', null, 8000));
    phones[6] = await open('phone7', phoneUrl, {}, c6);
    ok('It joins again mid-game: same seat, the TV says so, and the game\'s screen comes back', await waitFor(tv, () => AE.seats.list[6].on && AE.seats.list[6].name === 'GUS' && /GUS<\/b> is back/.test(document.getElementById('ae-toast').innerHTML), null, 8000) && await waitFor(phones[6], () => document.body.classList.contains('playing') && !document.querySelector('.frow') && document.getElementById('scr').textContent.trim().length > 0, null, 8000)); }
  // phone 2 pushes ahead: hold the stick right
  const px0 = await tv$(() => AE.game.R[1].px), z = await phones[1].locator('#zl').boundingBox(), cx = z.x + z.width / 2, cy = z.y + z.height / 2;
  await phones[1].mouse.move(cx, cy); await phones[1].mouse.down(); await phones[1].mouse.move(cx + 60, cy, { steps: 4 });
  ok('Holding the stick right pushes that runner ahead', await waitFor(tv, a => AE.game.R[1].px > a + 3.5, px0));
  await phones[1].mouse.up();
  // phone 3 jumps
  await tv$(() => { window.__air = 0; const p = AE.game.R[2]; const t = setInterval(() => { if (!AE.game || AE.game.def.id !== 'bluelights') return clearInterval(t); window.__air = Math.max(window.__air, p.ch.st.y); if (window.__busted == null) { const i = AE.game.R.findIndex(r => r.out); if (i >= 0) window.__busted = i; } if (AE.game.taser.n) window.__tased = true; }, 16); });
  await phones[2].locator('.bigb[data-i="0"]').dispatchEvent('pointerdown', { pointerId: 5, pointerType: 'touch', bubbles: true }); await phones[2].locator('.bigb[data-i="0"]').dispatchEvent('pointerup', { pointerId: 5, pointerType: 'touch', bubbles: true });
  ok('A quick tap on JUMP jumps', await waitFor(tv, () => window.__air > 0.3), await tv$(() => window.__air.toFixed(2)));
  { // a jump pressed just before the feet are down still counts, and DUCK in the air drops you into a duck that lasts a moment (stepped by hand, between two of the TV's own frames)
    const r = await tv$(() => { const G = AE.game, p = G.R[4], S = AE.seats, old = S.ctl, st = p.ch.st, clear = () => { p.stun = 0; p.safe = 1; p.px = 0; p.out = false; }, out = {}; let press = [0, 0]; S.ctl = s => s === p.seat ? { x: 0, y: 0, rx: 0, ry: 0, down: () => false, pressed: i => !!press[i] } : old(s);
      const step = (a = 0, b = 0) => { press = [a, b]; clear(); G.update(1 / 60); };
      try { for (let i = 0; i < 80 && st.y > 0; i++) step(); step(); step(1); step(); for (let i = 0; i < 90 && !(st.vy < 0 && st.y < 0.4); i++) step(); step(1); let again = false; for (let i = 0; i < 14; i++) { step(); if (st.vy > 3) again = true; } out.again = again;
        for (let i = 0; i < 90 && st.vy > 1; i++) step(); out.high = st.y; let n = 1; step(0, 1); while (st.y > 0 && n < 60) { step(); n++; } out.fall = n; step(); out.duck = p.duck; for (let i = 0; i < 24; i++) step(); out.up = !p.duck; }
      finally { S.ctl = old; } return out; });
    ok('A jump pressed just before landing still jumps', r.again, JSON.stringify(r));
    ok('DUCK in the air drops the runner fast, into a duck that lasts a moment and ends by itself', r.high > 0.8 && r.fall <= 8 && r.duck && r.up, JSON.stringify(r)); }
  await blSafe(900);
  ok('Every phone also gets a DUCK button', await waitFor(phones[4], () => /DUCK/.test(document.querySelector('.bigb[data-i="1"]')?.textContent || '')));
  // phone 4 flicks the stick up: one lane further back
  { const l0 = await tv$(() => AE.game.R[3].lane), z4 = await phones[3].locator('#zl').boundingBox(), x4 = z4.x + z4.width / 2, y4 = z4.y + z4.height / 2;
    await phones[3].mouse.move(x4, y4); await phones[3].mouse.down(); await phones[3].mouse.move(x4, y4 - 60, { steps: 4 });
    ok('Pushing the stick up moves that runner over a lane', await waitFor(tv, a => AE.game.R[3].lane > a || AE.game.R[3].out, l0)); await phones[3].mouse.up(); }
  ok('A one-run chase brings out the helicopter', await tv$(() => AE.game.level === 2 && AE.game.heli.on));
  ok('Trampolines, donuts and energy drinks lie in the lanes', await waitFor(tv, () => AE.game.items.length > 0));
  ok('The chase gets faster as it goes', await waitFor(tv, () => AE.game.speed > 6.6));
  ok('Fences and hedges come at the runners', await waitFor(tv, () => AE.game.obs.length > 0));
  await blSafe(0);
  ok('Nobody jumping means somebody gets busted', await waitFor(tv, () => AE.game.R.some(p => p.out), null, 60000));
  const bustedI = await tv$(() => window.__busted != null ? window.__busted : AE.game.R.findIndex(p => p.out));
  ok('A busted player\'s phone turns into the dog button', await waitFor(phones[bustedI], () => /SEND DOG/.test(document.getElementById('scr').textContent)));
  { // the stick moves a busted player's arrow over a lane, and the dog runs down that lane (stepped by hand; null: the run was over already)
    const r = await tv$(i => { const G = AE.game, S = AE.seats, old = S.ctl; if (!G || G.phase !== 'run' || !G.R[i].out) return null; const p = G.R[i]; let y = 0, b = 0; S.ctl = s => s === p.seat ? { x: 0, y, rx: 0, ry: y, down: () => false, pressed: k => k === 0 && !!b } : old(s);
      try { for (const d of G.dogs) { d.on = false; d.cool = 0; } G.update(1 / 60); G.update(1 / 60); const a0 = p.aim, up = a0 < 6 ? 1 : -1; y = up; G.update(1 / 60); y = 0; G.update(1 / 60); const a1 = p.aim; b = 1; G.update(1 / 60); const d = G.dogs.find(d => d.on && d.by === p), out = { moved: a1 - a0 === up, aim: a1, lane: d ? d.lane : null }; for (const d of G.dogs) { d.on = false; d.g.visible = false; d.cool = 0; } return out; } finally { S.ctl = old; } }, bustedI);
    ok('A busted player picks a lane with the stick, and the dog runs down it', !r || r.moved && r.lane === r.aim, JSON.stringify(r)); }
  await tv.screenshot({ path: 'tests/out/tv-bluelights.png' }); await phones[1].screenshot({ path: 'tests/out/phone-stick.png' });
  ok('BLUE LIGHTS draws in under 200 draw calls', (await draws()) < 200, await draws());
  await tv$(() => { if (AE.game && AE.game.dogs) for (const d of AE.game.dogs) d.cool = 0; });
  // the run may already be over by now (then the phone has moved on to the drinks card)
  try { const b = phones[bustedI].locator('.bigb').first(); await b.dispatchEvent('pointerdown', { pointerId: 6, pointerType: 'touch', bubbles: true }, { timeout: 3000 }); await b.dispatchEvent('pointerup', { pointerId: 6, pointerType: 'touch', bubbles: true }, { timeout: 3000 }); } catch { }
  ok('The dog button sends the police dog after a runner', await waitFor(tv, () => AE.state !== 'game' || !AE.game || (AE.game.dog && AE.game.dog.on) || AE.game.R.filter(p => !p.out).length < 2));
  // let the run end by itself: with nobody jumping, the last one standing wins
  ok('The run ends when one runner is left, and the drinks card opens', await waitFor(tv, () => AE.state === 'drinks' && AE.card, null, 90000));
  ok('The taser lit up a lane during the run', await tv$(() => !!window.__tased));
  const c1 = await tv$(() => ({ rows: AE.card.rows.map(r => ({ ...r })), names: AE.seats.list.map(s => s.name), phase: AE.card.phase }));
  const giver = c1.rows.findIndex(r => r.give > 0), takers = c1.rows.filter(r => r.take > 0).length;
  ok('Whoever got away hands out 2, everyone busted drinks 1', giver >= 0 && c1.rows[giver].give === 2 && takers === 6 && c1.rows.every((r, i) => i === giver || r.take === 1), JSON.stringify(c1.rows.map(r => [r.take, r.give])));
  ok('The winner\'s phone lists the six friends to hand sips to', await waitFor(phones[giver], () => document.querySelectorAll('.opts button[data-id^="to:"]').length === 6 && /Hand out 2 sips/i.test(document.getElementById('scr').textContent)));
  const victim = (giver + 1) % 7; let sips = 0; const cardSips = () => tv$(() => AE.card.rows.reduce((a, r) => a + r.take + r.got, 0));
  await phones[giver].locator('.opts button').nth(victim > giver ? victim - 1 : victim).click();
  ok('After one sip the phone asks for the other one', await waitFor(phones[giver], () => /Hand out 1 sip/i.test(document.getElementById('scr').textContent)));
  await phones[giver].locator('.opts button').nth(victim > giver ? victim - 1 : victim).click();
  ok('Two taps on one friend: that friend drinks 3 and is the thirstiest', await waitFor(tv, v => AE.card.phase === 'tally' && AE.seats.list[v].sips === 3 && AE.picker === AE.seats.list[v], victim));
  ok('The TV shows the sips over their heads', await waitFor(tv, () => [...document.querySelectorAll('.ae-chip.dr .big.take')].some(e => /DRINKS\s*3/.test(e.textContent))));
  sips += await cardSips(); await tv.waitForTimeout(700); await tv.screenshot({ path: 'tests/out/tv-drinks.png' });
  ok('The thirstiest player gets NEXT GAME on their phone', await waitFor(phones[victim], () => !!document.querySelector('.opts button[data-id="next"]')));
  await tapOpt(phones[victim], 'next');
  ok('NEXT goes back to the menu, and the thirstiest picks', await waitFor(tv, v => AE.state === 'menu' && AE.picker === AE.seats.list[v], victim));

  // ================= CUT THE RED ONE =================
  const picker2 = victim; // (the thirstiest of BLUE LIGHTS has the menu)
  await tapOpt(phones[picker2], 'redone'); await waitFor(tv, () => AE.state === 'story'); await waitFor(phones[picker2], () => !!document.querySelector('.opts button[data-id="go"]')); await tapOpt(phones[picker2], 'go');
  ok('CUT THE RED ONE starts with a bomb and a cutter', await waitFor(tv, () => AE.state === 'game' && AE.game.def.id === 'redone' && AE.game.phase === 'live' && AE.game.stage));
  const b1 = await tv$(() => ({ cutter: AE.seats.list.indexOf(AE.game.cutter.seat), safe: AE.game.stage.safe, live: AE.game.live.slice(), scraps: AE.game.stage.scraps.map(s => s.text), wires: AE.game.bomb.wires.length }));
  await tv$(() => { window.__glove = []; AE.game.glove.traverse(o => { if (o.isMesh) { const r = { freed: false }; o.geometry.addEventListener('dispose', () => { r.freed = true; }); window.__glove.push(r); } }); }); // (the cutter's glove, to see it go with the bomb)
  ok('The cutter\'s phone has one button per wire and no manual', await waitFor(phones[b1.cutter], n => document.querySelectorAll('.opts button[data-id^="w"]').length === n && !document.querySelector('.page'), b1.wires));
  const pages = (await Promise.all(phones.map((p, i) => i === b1.cutter ? [] : p.evaluate(() => [...document.querySelectorAll('.page')].map(e => e.textContent.replace(/^NOTE \d+/, ''))))));
  ok('Every reader holds a scrap, and together they hold the whole manual', pages.every((pg, i) => i === b1.cutter || pg.length >= 1) && pages.flat().sort().join('|') === b1.scraps.slice().sort().join('|'), `${pages.flat().length} scraps for 6 readers`);
  await phones[(b1.cutter + 1) % 7].screenshot({ path: 'tests/out/phone-scrap.png' });
  const reader = (b1.cutter + 1) % 7;
  ok('A reader cannot cut: their phone has no wires', (await phones[reader].locator('.opts button').count()) === 0);
  await tapOpt(phones[b1.cutter], 'w' + b1.safe);
  ok('One tap only aims the cutters', await waitFor(tv, s => AE.game.aim === s && AE.game.phase === 'live', b1.safe));
  await phones[b1.cutter].screenshot({ path: 'tests/out/phone-cutter.png' }); await tv.screenshot({ path: 'tests/out/tv-redone.png' });
  ok('CUT THE RED ONE (the train) draws in under 150 draw calls', (await draws()) < 150, await draws());
  await waitFor(phones[b1.cutter], () => /AGAIN/i.test(document.getElementById('scr').textContent)); await tapOpt(phones[b1.cutter], 'w' + b1.safe);
  ok('The second tap cuts, and the right wire defuses bomb 1', await waitFor(tv, () => AE.game.phase === 'safe' || AE.game.bombNo === 2));
  ok('Bomb 2 has a new cutter and needs two cuts', await waitFor(tv, c => AE.game.bombNo === 2 && AE.game.phase === 'live' && AE.seats.list.indexOf(AE.game.cutter.seat) === (c + 1) % 7 && document.querySelectorAll('.hud-redone .dots i').length === 2, b1.cutter, 20000));
  ok('The last cutter\'s glove is freed when the next one puts theirs on (two were left on the graphics card every game)', await tv$(() => window.__glove.length > 0 && window.__glove.every(r => r.freed)), await tv$(() => JSON.stringify(window.__glove)));
  { // the train: a tunnel repaints the wires and deals a new manual; a jolt knocks the cutters off their wire
    const t0 = await tv$(() => ({ cols: AE.game.colors.join(), scraps: AE.game.stage.scraps.map(s => s.text).join('|'), cutter: AE.seats.list.indexOf(AE.game.cutter.seat) }));
    await waitFor(phones[t0.cutter], () => document.querySelectorAll('.opts button[data-id^="w"]').length > 0);
    await tv$(() => AE.game.tunnel());
    ok('In a tunnel it goes dark and the cutter\'s phone loses its wires', await waitFor(phones[t0.cutter], () => /TUNNEL/.test(document.getElementById('scr').textContent) && !document.querySelector('.opts button[data-id^="w"]')) && await tv$(() => AE.game.dark > 0 || AE.game.tunnels === 1));
    ok('Out of the tunnel the wires have new colours and the readers have a new manual', await waitFor(tv, o => AE.game.dark === 0 && AE.game.tunnels === 1 && AE.game.colors.join() !== o.cols && AE.game.stage.scraps.map(s => s.text).join('|') !== o.scraps, t0, 10000), JSON.stringify(await tv$(() => AE.game.colors)));
    const cols = await tv$(() => AE.game.live.map(i => AE.game.bomb.wires[i]));
    ok('The cutter\'s phone shows the new colours', await waitFor(phones[t0.cutter], c => { const b = [...document.querySelectorAll('.opts button[data-id^="w"]')].map(e => e.textContent); return b.length === c.length && c.every((k, i) => b[i].toUpperCase().includes(k.toUpperCase())); }, cols));
    const a = await tv$(() => AE.game.live[0]); await tapOpt(phones[t0.cutter], 'w' + a); await waitFor(tv, s => AE.game.aim === s, a);
    await tv$(() => AE.game.jolt());
    ok('A jolt knocks the cutters off their wire', await waitFor(tv, () => AE.game.aim === -1 && AE.game.jolts === 1 && AE.game.phase === 'live', null, 5000));
  }
  { // phones that fall asleep in the middle of a bomb: the scraps and the cutters go to friends who are awake
    const all = await tv$(() => AE.game.stage.scraps.map(s => s.n).sort().join());
    const a = await tv$(() => { const w = AE.game.W.find(w => w !== AE.game.cutter && w.scraps.length); w.seat.on = false; return AE.seats.list.indexOf(w.seat); });
    ok('A reader\'s phone falls asleep: its scraps go to friends who are awake', await waitFor(tv, ([i, all]) => { const s = AE.seats.list[i], hold = AE.game.W.filter(w => w.scraps.length); return AE.game.phase === 'live' && hold.every(w => w.seat !== s) && hold.flatMap(w => w.scraps.map(s => s.n)).sort().join() === all; }, [a, all], 8000));
    await tv$(i => { AE.seats.list[i].on = true; }, a);
    const c = await tv$(() => { AE.game.cutter.seat.on = false; return AE.seats.list.indexOf(AE.game.cutter.seat); });
    ok('The cutter\'s phone falls asleep: the next friend gets the cutters, the wires and no scrap', await waitFor(tv, c => AE.game.phase === 'live' && AE.seats.list.indexOf(AE.game.cutter.seat) === (c + 1) % 7 && !AE.game.cutter.scraps.length && AE.game.stage.scraps.length === AE.game.W.reduce((n, w) => n + w.scraps.length, 0), c, 15000) && await waitFor(phones[(c + 1) % 7], () => document.querySelectorAll('.opts button[data-id^="w"]').length > 0));
    await tv$(i => { AE.seats.list[i].on = true; }, c);
  }
  const b2 = await tv$(() => ({ cutter: AE.seats.list.indexOf(AE.game.cutter.seat), safe: AE.game.stage.safe, live: AE.game.live.slice(), kinds: AE.game.stage.scraps.map(s => s.kind) }));
  ok('From bomb 2 the true rule is split over two scraps', b2.kinds.includes('pointer') && b2.kinds.filter(k => k === 'marked').length >= 2, b2.kinds.join());
  await waitFor(phones[b2.cutter], n => document.querySelectorAll('.opts button[data-id^="w"]').length === n, b2.live.length);
  await tapOpt(phones[b2.cutter], 'w' + b2.safe); await waitFor(tv, s => AE.game.aim === s, b2.safe); await waitFor(phones[b2.cutter], () => /AGAIN/i.test(document.getElementById('scr').textContent)); await tapOpt(phones[b2.cutter], 'w' + b2.safe);
  ok('A right cut on bomb 2 brings new scraps and one wire fewer', await waitFor(tv, o => AE.game.phase === 'live' && AE.game.live.length === o.live.length - 1 && !AE.game.live.includes(o.safe) && document.querySelectorAll('.hud-redone .dots i.ok').length === 1, b2));
  const wrong = await tv$(() => AE.game.live.find(i => i !== AE.game.stage.safe));
  await waitFor(phones[b2.cutter], n => document.querySelectorAll('.opts button[data-id^="w"]').length === n, b2.live.length - 1);
  await tapOpt(phones[b2.cutter], 'w' + wrong); await waitFor(tv, s => AE.game.aim === s, wrong); await waitFor(phones[b2.cutter], () => /AGAIN/i.test(document.getElementById('scr').textContent)); await tapOpt(phones[b2.cutter], 'w' + wrong);
  ok('The wrong wire: BANG', await waitFor(tv, () => AE.game && AE.game.phase === 'boom'));
  ok('After a BANG the TV shows the scrap that was right and the wire it meant', await tv$(() => { const g = AE.game, t = document.querySelector('.hud-redone.boom .truth'); return !!t && t.textContent.includes(`It was wire ${g.live.indexOf(g.stage.safe) + 1}, ${g.bomb.wires[g.stage.safe].toUpperCase()}`) && g.stage.scraps.some(s => t.textContent.includes(s.text)); }).catch(() => false), await tv$(() => (document.querySelector('.truth') || {}).textContent));
  await tv.waitForTimeout(250); await tv.screenshot({ path: 'tests/out/tv-bang.png' });
  ok('After the last bomb the drinks card opens', await waitFor(tv, () => AE.state === 'drinks' && AE.card, null, 20000));
  const c3 = await tv$(() => AE.card.rows.map(r => [r.take, r.give]));
  ok('The one who defused hands out 1; the one who blew it drinks 2, everyone else 1', c3[b1.cutter][1] === 1 && c3[b2.cutter][0] === 2 && c3.every((r, i) => i === b2.cutter || r[0] === 1), JSON.stringify(c3));
  await waitFor(tv, () => AE.card.phase === 'tally', null, 12000); // nobody hands the sip out: time runs out and it lands at random
  ok('Sips nobody handed out land on friends at random', await tv$(() => AE.card.rows.reduce((a, r) => a + r.got, 0) === AE.card.rows.reduce((a, r) => a + r.give, 0) && AE.card.rows.every(r => r.left === 0)));
  sips += await cardSips(); const sums = await tv$(() => AE.seats.list.map(s => s.sips));
  ok('The sip sheet adds up across the night', sums.reduce((a, b) => a + b, 0) === sips && sips > 15, `${sums.join()} = ${sips}`);
  }

  // ================= CRACK HEAD ALLEY =================
  if (section('alley')) {
  await play('alley');
  ok('CRACK HEAD ALLEY starts with seven junk cars racing', await waitFor(tv, () => AE.state === 'game' && AE.game.def.id === 'alley' && AE.game.C.length === 7 && AE.game.phase === 'race'));
  await tv$(() => { AE.game.safe = true; }); // (these phones lie on the table most of the time: one long race that nobody drops out of, until the checks are done)
  const driving = async i => { await waitFor(tv, i => AE.state !== 'game' || AE.game.phase === 'race' && !AE.game.C[i].out, i, 30000); await waitFor(phones[i], () => !!document.getElementById('zl'), null, 5000); };
  ok('Seven players drive seven different kinds of junk', await tv$(() => new Set(AE.game.C.map(c => c.kind)).size === 7), JSON.stringify(await tv$(() => AE.game.C.map(c => c.kind))));
  ok('Every phone gets a stick and a HOP button', (await Promise.all(phones.map(p => waitFor(p, () => !!document.getElementById('zl') && /HOP/.test(document.querySelector('.bigb')?.textContent || ''))))).every(Boolean));
  await driving(1);
  { const za = await phones[1].locator('#zl').boundingBox(), ax = za.x + za.width / 2, ay = za.y + za.height / 2, lat0 = await tv$(() => AE.game.C[1].lat);
    await phones[1].mouse.move(ax, ay); await phones[1].mouse.down(); await phones[1].mouse.move(ax + 60, ay, { steps: 4 });
    ok('Pushing the stick right slides that car to the right', await waitFor(tv, l0 => { const c = AE.game.C[1]; return c.out || AE.state !== 'game' || c.lat > Math.min(l0 + 0.8, 2.6); }, lat0, 8000)); await phones[1].mouse.up(); }
  // puts a thing on the road right in front of a car, on a clear stretch, and looks if it does its work (again, if a shove or a pill got in between)
  const onRoad = async (i, k, seen) => { for (let n = 0; n < 5; n++) { await driving(i);
    await tv$(([i, k]) => { if (AE.state !== 'game') return; const F = AE.game.feats, c = AE.game.C[i]; if (c.out) return; for (let j = F.length; j-- > 0;) if (F[j].k !== 'cross' && F[j].d > c.d - 2 && F[j].d < c.d + 7) F.splice(j, 1); c.y = 0; c.vy = 0; c.boost = c.slip = c.slow = c.numb = c.ditch = 0; F.push({ k, d: c.d + 1.2, lat: c.lat, w: 1.2, l: 2.6 }); }, [i, k]);
    if (await waitFor(tv, seen, i, 2500)) return true; } return false; };
  await driving(3); await tv$(() => { const G = AE.game; G.safe = false; for (const c of G.C) { c.idle = 0; c.grace = 1e9; } G.C[3].idle = 6; });
  ok('A phone nobody touches for six seconds nods off, and its car slows down', await waitFor(tv, () => { const c = AE.game.C[3]; return AE.state !== 'game' || c.out || (c.idle > 6 && c.boost <= 0 && c.v > 6 && c.v < 12); }, null, 8000), JSON.stringify(await tv$(() => AE.game && [AE.game.C[3].idle, AE.game.C[3].v, AE.game.C[3].out])));
  await tv$(() => { if (AE.state === 'game') { AE.game.safe = true; for (const c of AE.game.C) c.grace = 0; } });
  ok('Yellow arrows on the road are a boost', await onRoad(3, 'pad', i => { if (AE.state !== 'game') return true; const c = AE.game.C[i]; return c.out || c.boost > 0; }));
  ok('A ramp sends the car flying', await onRoad(4, 'ramp', i => { if (AE.state !== 'game') return true; const c = AE.game.C[i]; return c.out || c.y > 0.3; }));
  ok('Oil makes the car slide', await onRoad(5, 'oil', i => { if (AE.state !== 'game') return true; const c = AE.game.C[i]; return c.out || c.slip > 0; }));
  ok('Burning trash slows the car down', await onRoad(6, 'trash', i => { if (AE.state !== 'game') return true; const c = AE.game.C[i]; return c.out || c.slow > 0; }));
  await driving(2); await tapB(phones[2]);
  ok('The HOP button jumps', await waitFor(tv, () => AE.game.C[2].y > 0.1 || AE.game.C[2].out || AE.state !== 'game', null, 6000));
  await driving(1);
  { const za = await phones[1].locator('#zl').boundingBox(), ax = za.x + za.width / 2, ay = za.y + za.height / 2;
    await phones[1].mouse.move(ax, ay); await phones[1].mouse.down(); await phones[1].mouse.move(ax, ay + 70, { steps: 4 });
    ok('Pulling the stick back brakes', await waitFor(tv, () => { const c = AE.game.C[1]; return c.out || AE.state !== 'game' || (c.brake > 0.5 && c.v < 6); }, null, 6000)); await phones[1].mouse.up(); }
  await driving(1);
  { const za = await phones[1].locator('#zl').boundingBox(), ax = za.x + za.width / 2, ay = za.y + za.height / 2;
    const n = await tv$(() => { const G = AE.game, c = G.C[1]; if (AE.state !== 'game' || G.phase !== 'race' || c.out) return -1; window.__tr = [G.cross(24), G.sprint, c.trains]; for (const o of G.C) if (o !== c) o.held = __tr[0]; return 1; });
    await phones[1].mouse.move(ax, ay); await phones[1].mouse.down(); await waitFor(tv, () => AE.state !== 'game' || AE.game.sprint !== __tr[1] || AE.game.C[1].out || __tr[0].f.d - AE.game.C[1].d < 11, null, 8000); await phones[1].mouse.move(ax, ay + 70, { steps: 4 });
    ok('A car that brakes for a train stands at the gate, and is not hit or left behind while it waits', n < 0 || await waitFor(tv, () => { if (AE.state !== 'game' || AE.game.sprint !== __tr[1] || AE.game.phase !== 'race') return true; const c = AE.game.C[1], x = __tr[0]; return x.st === 'done' && !c.out && c.trains === __tr[2] && c.d < x.f.d + 14; }, null, 20000), JSON.stringify(await tv$(() => window.__tr && AE.game.C && [__tr[0].st, __tr[0].f.d, AE.game.C[1].d, AE.game.C[1].out, AE.game.C[1].trains]))); await phones[1].mouse.up(); }
  await tv$(() => { if (AE.state === 'game' && !AE.game.C[4].out) { AE.game.C[4].y = 0; AE.game.pill(4); } });
  ok('A pill bottle makes a car numb', await waitFor(tv, () => AE.state !== 'game' || AE.game.C.some(c => c.numb > 0) || AE.game.C[4].out, null, 6000));
  await tv$(() => { if (AE.state === 'game' && !AE.game.C[5].out) { const c = AE.game.C[5]; c.y = 0; c.vy = 0; AE.game.barrel(5, 1.0); } });
  ok('A red barrel blows up when a car hits it', await waitFor(tv, () => AE.state !== 'game' || AE.game.feats.some(f => f.k === 'barrel' && f.live === false) || AE.game.C[5].out, null, 6000));
  if (await tv$(() => AE.state === 'game' && AE.game.dist === 'yard' && AE.game.train(1))) {
    ok('The train comes when the gates go down', await waitFor(tv, () => AE.state !== 'game' || AE.game.crosses[1].st === 'train', null, 8000));
    await tv$(() => { if (AE.state !== 'game') return; const x = AE.game.crosses[1], c = AE.game.C.find(c => !c.out); if (c && x.st === 'train') { c.d = x.f.d; c.lat = Math.max(-3, Math.min(3, x.pos - 4)); c.y = 0; } });
    ok('A car on the tracks gets flattened', await waitFor(tv, () => AE.state !== 'game' || AE.game.C.some(c => c.trains > 0), null, 4000));
  }
  ok('The TV shows the road well past the leader: over 12 units, a second at full speed', await waitFor(tv, () => { if (AE.state !== 'game') return true; const G = AE.game; if (G.phase !== 'race' || !G.lead) return false; const v = G.camera.position.clone(); for (let k = 1; k <= 12; k++) { const p = G.at(G.lead.d + k); v.set(p.x, 0, p.z).project(G.camera); if (Math.abs(v.x) > 1 || Math.abs(v.y) > 1) return false; } return true; }, null, 15000));
  await tv.screenshot({ path: 'tests/out/tv-alley.png' });
  ok('CRACK HEAD ALLEY draws in under 200 draw calls', (await draws()) < 200, await draws());
  await waitFor(tv, () => AE.state !== 'game' || AE.game.phase === 'race', null, 20000); // (a slow run can reach here between sprints, and nobody was pushed back)
  await tv$(() => { if (AE.state === 'game' && AE.game.phase === 'race') { AE.game.safe = false; const c = AE.game.C[0]; if (!c.out) { c.d -= 20; c.grace = 0; } } });
  ok('Falling behind blows a car up, and its phone gets THROW OIL', await waitFor(tv, () => AE.state !== 'game' || AE.game.C.some(c => c.out), null, 40000) && await tv$(() => AE.state !== 'game' || AE.game.C.findIndex(c => c.out) >= 0).then(async any => { const i = await tv$(() => AE.state === 'game' ? AE.game.C.findIndex(c => c.out) : -1); return i < 0 || await waitFor(phones[i], () => /THROW OIL/.test(document.getElementById('scr').textContent), null, 5000); }));
  await tv$(() => { if (AE.state === 'game' && AE.game.phase === 'race' && AE.game.lead) for (const c of AE.game.C) c.d += AE.game.END - 30 - AE.game.lead.d; }); // (to the final stretch)
  ok('The sprint ends and the drinks card opens', await waitFor(tv, () => AE.state === 'drinks' && AE.card, null, 90000));
  { const r = await tv$(() => AE.card.rows.map(r => [r.take, r.give, !!r.win])); ok('The sprint winner hands out 3, every explosion is a sip', r.filter(x => x[2]).length >= 1 && r.every(x => x[2] ? x[1] === 3 : x[1] === 0) && r.reduce((a, x) => a + x[0], 0) > 0, JSON.stringify(r)); }
  await waitFor(tv, () => AE.card.phase === 'tally', null, 12000);
  }

  // ================= BEAR CAMP =================
  if (section('bear')) {
  await play('bear');
  ok('BEAR CAMP starts with seven campers and a hungry bear', await waitFor(tv, () => AE.state === 'game' && AE.game.def.id === 'bear' && AE.game.Cs.length === 7 && AE.game.phase === 'hunt' && AE.game.bear.on));
  ok('Every phone gets a stick and SHOVE', (await Promise.all(phones.map(p => waitFor(p, () => /SHOVE/.test(document.querySelector('.bigb')?.textContent || ''))))).every(Boolean));
  await tv$(() => { const a = AE.game.Cs[0], b = AE.game.Cs[1]; if (a.out || b.out) return; a.stun = b.stun = 0; a.cool = 0; a.h = 0; b.x = a.x; b.z = a.z + 0.8; });
  await tapB(phones[0], 0, 21);
  ok('SHOVE sits down the friend in front', await waitFor(tv, () => AE.game.Cs[1].stun > 0 || AE.game.Cs[0].out || AE.game.Cs[1].out, null, 6000));
  { const n0 = await tv$(() => { const G = AE.game, a = G.Cs[0], b = G.Cs[1]; if (a.out || b.out) return -1; a.stun = b.stun = 0; a.cool = 0; a.dive = 0; a.h = 0; a.x = 0; a.z = -4; b.x = 0; b.z = -3.2; b.up = 30; return a.shoves; });
    if (n0 >= 0) { await tapB(phones[0], 0, 21); ok('Somebody who has just got up is only pushed, not put down again', await waitFor(tv, n => { const G = AE.game; return AE.state !== 'game' || G.Cs[0].out || G.Cs[1].out || G.Cs[0].shoves > n || G.Cs[0].dive > 0; }, n0, 6000) && await tv$(() => AE.state !== 'game' || AE.game.Cs[1].out || AE.game.Cs[1].stun <= 0)); await tv$(() => { if (AE.state === 'game') AE.game.Cs[1].up = 0; }); } }
  await tv$(() => { const G = AE.game, a = G.Cs.find(c => !c.out && !c.seat.bot); window.__bd = null; if (!a) return; a.stun = 0; a.cool = 0; a.x = 0; a.z = -4; a.vx = a.vz = 0; for (const c of G.Cs) if (c !== a) { c.x = Math.sign(c.x || 1) * 9; c.z = 3; } window.__bd = G.Cs.indexOf(a); });
  { const i = await tv$(() => window.__bd); if (i != null) { await tapB(phones[i], 0, 21); ok('With nobody in front the same button is a dive', await waitFor(tv, i => AE.state !== 'game' || AE.game.Cs[i].dive > 0 || Math.abs(AE.game.Cs[i].x) + Math.abs(AE.game.Cs[i].z + 4) > 0.6, i, 6000)); } }
  await tv.screenshot({ path: 'tests/out/tv-bear.png' });
  ok('The bear walks round a rock between it and a camper, without pushing its head through', await tv$(async () => { const G = AE.game, b = G.bear, rock = { x: -6.6, z: 1.7 }, c = G.Cs.find(c => !c.out); if (!c || G.phase !== 'hunt') return true; let deep = 9;
    for (const o of G.Cs) if (o !== c && !o.out) { o.x = 9.5; o.z = 1; o.stun = 30; } Object.assign(b, { x: -2.6, z: 1.5, h: -Math.PI / 2, v: 0, st: 'stalk', t: 0, tgt: c, hid: 0 });
    for (const t = Date.now(); Date.now() - t < 15000;) { if (AE.state !== 'game' || G.phase !== 'hunt' || c.out || b.x < -6) break; b.next = 9; b.tgt = c; c.x = -9.6; c.z = 1.7; c.stun = 1; c.dive = 0; deep = Math.min(deep, Math.hypot(b.x + Math.sin(b.h) * 1.7 - rock.x, b.z + Math.cos(b.h) * 1.7 - rock.z)); await new Promise(r => setTimeout(r, 8)); }
    b.next = 3; for (const o of G.Cs) o.stun = 0; return (c.out || b.x < -5 || G.phase !== 'hunt') && deep > 0.9; }));
  ok('The bear rears up before it charges in a straight line, and a rock stops it', await tv$(async () => { const G = AE.game, b = G.bear, until = async (f, ms) => { const t = Date.now(); while (Date.now() - t < ms) { if (AE.state !== 'game' || G.phase !== 'hunt') return true; if (f()) return true; await new Promise(r => setTimeout(r, 8)); } return false; };
    G.restand(); for (const c of G.Cs) if (!c.out) { c.x = -9.5; c.z = 1.7; c.stun = 30; } Object.assign(b, { x: -1.6, z: 1.7, h: -Math.PI / 2, v: 0, st: 'stalk', t: 0, next: 0, tgt: G.Cs.find(c => !c.out), hid: 3 }); // (hid: they have kept that rock between them and it for a while)
    const r = await until(() => b.st === 'rear', 6000), d = r && await until(() => b.st === 'dizzy', 9000); for (const c of G.Cs) c.stun = 0; return r && d; }), await tv$(() => AE.game && AE.game.bear && AE.game.bear.st));
  ok('The second charge into the same rock breaks it, so nobody can circle it all night, and the next round has it back', await tv$(async () => { const G = AE.game, b = G.bear, rock = G.stands[0]; if (AE.state !== 'game' || G.phase !== 'hunt') return true; G.restand(); rock.hp = 1;
    for (const c of G.Cs) if (!c.out) { c.x = -9.5; c.z = 1.7; c.stun = 30; } Object.assign(b, { x: -1.6, z: 1.7, h: -Math.PI / 2, v: 0, st: 'stalk', t: 0, next: 0, tgt: G.Cs.find(c => !c.out), hid: 3 });
    for (const t = Date.now(); Date.now() - t < 15000 && !rock.flat;) { if (AE.state !== 'game' || G.phase !== 'hunt') return true; await new Promise(r => setTimeout(r, 8)); }
    const gone = rock.flat && !rock.g.visible; G.restand(); for (const c of G.Cs) c.stun = 0; return gone && !rock.flat && rock.g.visible && rock.hp === 2; }));
  ok('BEAR CAMP draws in under 200 draw calls', (await draws()) < 200, await draws());
  ok('The bear eats someone, and their phone turns into a raccoon', await waitFor(tv, () => AE.state !== 'game' || AE.game.Cs.some(c => c.out), null, 40000) && await (async () => { const i = await tv$(() => AE.state === 'game' ? AE.game.Cs.findIndex(c => c.out) : -1); return i < 0 || await waitFor(phones[i], () => /TRIP/.test(document.getElementById('scr').textContent), null, 5000); })());
  ok('The round ends and the drinks card opens', await waitFor(tv, () => AE.state === 'drinks' && AE.card, null, 60000));
  { const r = await tv$(() => AE.card.rows.map(r => [r.take, r.give, !!r.win])); ok('The first one eaten drinks 1, the survivors hand out 2', r.filter(x => x[0] === 1).length === 1 && r.every(x => x[2] ? x[1] === 2 : x[1] === 0), JSON.stringify(r)); }
  ok('The picture filter is gone after the forest', (await tv$(() => document.getElementById('cv').style.filter)) === '');
  await waitFor(tv, () => AE.card.phase === 'tally', null, 12000);
  }

  // ================= DYNAMITE FISHING =================
  if (section('fishing')) {
  await play('fishing');
  ok('DYNAMITE FISHING starts with fish in the lake', await waitFor(tv, () => AE.state === 'game' && AE.game.def.id === 'fishing' && AE.game.fish.length > 10 && AE.game.phase === 'cast'));
  ok('Every phone gets one big HOLD button', (await Promise.all(phones.map(p => waitFor(p, () => /HOLD/.test(document.querySelector('.bigb')?.textContent || ''))))).every(Boolean));
  { const f = await tv$(() => { const G = AE.game, L = G.fish.filter(f => !f.dead), hit = f => { for (let h = 0; h <= 3; h += 0.05) { const [x, y, r] = G.ring(h); if (Math.hypot(f.x - x, (f.y - y) * 1.2) < r) return true; } return false; }; return [L.filter(hit).length, L.length]; });
    ok('Nearly every fish off the dock is one that some throw can reach', f[0] >= f[1] * 0.85, f.join(' of ')); } // (big ones used to swim far out and deep, where no stick ever went off)
  { const b0 = phones[0].locator('.bigb'), b1 = phones[1].locator('.bigb');
    await b0.dispatchEvent('pointerdown', { pointerId: 30, pointerType: 'touch', bubbles: true }); await b1.dispatchEvent('pointerdown', { pointerId: 31, pointerType: 'touch', bubbles: true });
    ok('Holding lights the fuse', await waitFor(tv, () => AE.game.C[0].lit && AE.game.C[1].lit));
    await waitFor(tv, () => AE.game.C[0].held > 1.2); await b0.dispatchEvent('pointerup', { pointerId: 30, pointerType: 'touch', bubbles: true });
    ok('Letting go throws it out over the water', await waitFor(tv, () => AE.game.C[0].done && (!!AE.game.C[0].fly || AE.game.phase !== 'cast')));
    ok('Holding past the end of the fuse blows up in your hand', await waitFor(tv, () => AE.game.C[1].selfs === 1, null, 12000));
    await b1.dispatchEvent('pointerup', { pointerId: 31, pointerType: 'touch', bubbles: true }); }
  await tv.screenshot({ path: 'tests/out/tv-fishing.png' });
  ok('DYNAMITE FISHING draws in under 200 draw calls', (await draws()) < 200, await draws());
  // ----- after the last cast: the game warden, Uncle Dale's pontoon, the chase to the county line -----
  ok('After the last cast the game warden comes and the crew runs in Uncle Dale\'s boat', await waitFor(tv, () => AE.state === 'game' && AE.game.phase === 'chase' && AE.game.W.on, null, 60000), await tv$(() => AE.game && AE.game.phase));
  ok('Every phone turns into a throw-it-at-the-warden button', (await Promise.all(phones.map(p => waitFor(p, () => /HOLD/.test(document.querySelector('.bigb')?.textContent || '') && /warden/i.test(document.querySelector('.bigb')?.textContent || ''), null, 8000)))).every(Boolean));
  await phones[1].locator('.bigb').dispatchEvent('pointerdown', { pointerId: 41, pointerType: 'touch', bubbles: true }); // (phone 2 holds on, and on: see below)
  { const b0 = phones[0].locator('.bigb');
    await b0.dispatchEvent('pointerdown', { pointerId: 40, pointerType: 'touch', bubbles: true });
    await waitFor(tv, () => AE.game.C[0].lit && AE.game.C[0].held > 0.6, null, 8000); await tv$(() => AE.game.park(0)); // the warden waits right under phone 1's arrow
    await b0.dispatchEvent('pointerup', { pointerId: 40, pointerType: 'touch', bubbles: true });
    ok('A stick thrown into the warden\'s boat spins him out and counts as a hit', await waitFor(tv, () => AE.state !== 'game' || AE.game.C[0].hits >= 1 && AE.game.W.hits >= 1, null, 10000), await tv$(() => AE.game && JSON.stringify({ hits: AE.game.C[0].hits, lit: AE.game.C[0].lit, fly: AE.game.C[0].fly && AE.game.C[0].fly.state }))); }
  // (the hat came back on a little bigger after every hit: by the end of a chase it filled the screen)
  ok('The warden puts his spare hat on, and it is no bigger than the last one', await waitFor(tv, () => AE.state !== 'game' || AE.game.W.hatT >= 1.8 && Math.abs(AE.game.W.hat.scale.x - 1) < 0.02, null, 8000), await tv$(() => AE.game && AE.game.W && AE.game.W.hat.scale.x));
  // (a thumb that stayed down after the bang lit the next stick by itself, and the next)
  ok('Held too long on the boat, it goes off once: the next one waits until the button is let go', await waitFor(tv, () => AE.state !== 'game' || AE.game.C[1].selfs === 2 && AE.game.C[1].stun <= 0, null, 15000) && (await tv.waitForTimeout(500 * SLOW), await tv$(() => AE.state !== 'game' || AE.game.C[1].selfs === 2 && !AE.game.C[1].lit)), await tv$(() => AE.game && JSON.stringify({ selfs: AE.game.C[1].selfs, stun: AE.game.C[1].stun, lit: AE.game.C[1].lit })));
  await phones[1].evaluate(() => dispatchEvent(new PointerEvent('pointerup', { pointerId: 41, pointerType: 'touch', bubbles: true })));
  // (three keeps the first place of a batch: the far bank's trees, the weeds and the rocks were gone a few seconds into the chase)
  ok('The trees and the weeds stay with the boat all the way', await tv$(() => { const L = []; AE.game.scene.traverseVisible(o => { if (o.isInstancedMesh) L.push(o.frustumCulled); }); return L.length > 5 && !L.includes(true); }));
  { const sm = await smallText(); ok("DYNAMITE FISHING's words on the TV read from the couch: none under 13 px", !sm.length, JSON.stringify(sm)); }
  await tv.screenshot({ path: 'tests/out/tv-fishing-chase.png' });
  ok('The chase draws in under 200 draw calls', (await draws()) < 200, await draws());
  await tv$(() => AE.game.sandbar());
  ok('A sandbar stops the boat and every phone says PUSH', await waitFor(tv, () => AE.game.run.bar && !AE.game.run.bar.done) && (await Promise.all(phones.map(p => waitFor(p, () => /PUSH/.test(document.querySelector('.bigb')?.textContent || ''), null, 8000)))).every(Boolean));
  for (let i = 0; i < 7; i++) await phones[i].locator('.bigb').dispatchEvent('pointerdown', { pointerId: 50 + i, pointerType: 'touch', bubbles: true });
  ok('Everybody holding PUSH gets the boat off the sandbar', await waitFor(tv, () => AE.state !== 'game' || AE.game.run.bar.done && AE.game.run.bar.most >= 5, null, 12000), await tv$(() => AE.game && JSON.stringify(AE.game.run.bar)));
  for (let i = 0; i < 7; i++) await phones[i].evaluate(id => dispatchEvent(new PointerEvent('pointerup', { pointerId: id, pointerType: 'touch', bubbles: true })), 50 + i);
  { const lb = await tv$(() => { const G = AE.game; if (AE.state !== 'game') return -1; G.C[3].catch.push({ def: { name: 'TEST PIKE', len: 1 }, lb: 99 }); Object.assign(G.W, { park: null, stun: 0, back: 0, cool: 0, hold: 0, stuck: 0 }); G.W.x = G.bx - 4.6 - 2.7; return 99; });
    ok('When the warden catches the boat he takes the heaviest fish aboard', lb < 0 || await waitFor(tv, w => AE.state !== 'game' || AE.game.lastBust && AE.game.lastBust.lb === w && AE.game.C[3].lost >= 1, lb, 8000), await tv$(() => AE.game && JSON.stringify({ last: AE.game.lastBust, gap: AE.game.gap, ph: AE.game.phase }))); }
  ok('A deputy on a jet ski joins the chase', await waitFor(tv, () => AE.state !== 'game' || AE.game.D.on || AE.game.D.done, null, 40000));
  ok('Reaching the county line gets the crew away from the warden', await waitFor(tv, () => AE.state !== 'game' || AE.game.run.escaped, null, 60000));
  ok('After the county line the drinks card opens', await waitFor(tv, () => AE.state === 'drinks' && AE.card, null, 30000));
  { const r = await tv$(() => AE.card.rows.map(r => [r.take, r.give, !!r.win])); ok('The heaviest catch hands out 2 and a hit on the warden 1; blowing yourself up or losing a fish to him is a sip', r[1][0] >= 1 && r[3][0] >= 1 && r[0][1] >= 1 && r.filter(x => x[2]).every(x => x[1] >= 2), JSON.stringify(r)); }
  }
  // ================= BLACK FRIDAY =================
  if (section('blackfriday')) {
  await tally();
  await play('blackfriday');
  ok('BLACK FRIDAY starts: seven employees, and the doors open', await waitFor(tv, () => AE.state === 'game' && AE.game.def.id === 'blackfriday' && AE.game.F.length === 7 && AE.game.phase === 'play' && AE.game.live > 0, null, 20000));
  ok('Every phone gets two sticks (walk and aim)', (await Promise.all(phones.map(p => waitFor(p, () => !!document.getElementById('zl') && !!document.getElementById('sr'))))).every(Boolean));
  { const zr = await phones[1].locator('#zr').boundingBox(), ax = zr.x + zr.width / 2, ay = zr.y + zr.height / 2;
    await phones[1].mouse.move(ax, ay); await phones[1].mouse.down(); await phones[1].mouse.move(ax + 70, ay, { steps: 4 });
    ok('The right stick reaches the TV as aim', await waitFor(tv, () => (AE.seats.ctl(AE.game.F[1].seat).ax || 0) > 0.5, null, 6000)); await phones[1].mouse.up(); }
  ok('The weapons fire by themselves and stop shoppers', await waitFor(tv, () => { if (AE.state !== 'game') return true; for (const f of AE.game.F) f.idle = 0; return AE.game.F.reduce((a, f) => a + f.ko, 0) >= 5; }, null, 30000)); // (idle: nobody touches these phones, and a weapon rests after 12 s of that)
  await tv$(() => { const f = AE.game.F[0]; if (AE.game.phase === 'play') AE.game.spawnCrate('drink', f.x + 0.3, f.z); });
  ok('Walking over a crate gives its power-up (energy drink)', await waitFor(tv, () => AE.state !== 'game' || AE.game.phase !== 'play' || AE.game.F[0].boost > 0, null, 6000));
  await tv$(() => { const g = AE.game; if (g.phase !== 'play') return; const a = g.F[1], b = g.F[2]; a.hp = -1; b.x = a.x + 0.5; b.z = a.z; b.down = false; b.hp = 100; b.inv = 9; });
  ok('A downed employee gets back up when a friend stands next to them', await waitFor(tv, () => AE.state !== 'game' || AE.game.phase !== 'play' || (AE.game.F[1].downs >= 1 && !AE.game.F[1].down), null, 12000));
  ok('Seven employees carry seven different weapons', await tv$(() => new Set(AE.game.F.map(f => f.w.k)).size === 7));
  await tv$(() => { const g = AE.game; if (g.phase !== 'play') return; const s = g.spawn('reseller', 1, 'loot'); if (!s) return; s.x = 0.6; s.z = -1.95; s.hp = 999; window.BFT = s; });
  ok('A thief grabs a doorbuster TV off the pallet', await waitFor(tv, () => AE.state !== 'game' || AE.game.phase !== 'play' || !window.BFT || window.BFT.tv || AE.game.stolen > 0, null, 8000));
  ok('A TV carried out the doors is gone for good', await waitFor(tv, () => AE.state !== 'game' || AE.game.phase !== 'play' || !window.BFT || AE.game.stolen >= 1, null, 15000));
  await tv$(() => { const g = AE.game; if (g.phase !== 'play') return; const s = g.spawn('reseller', 1, 'loot'); if (!s) return; s.x = -0.6; s.z = -1.95; s.hp = 999; window.BFT = s; });
  { const got = await waitFor(tv, () => AE.state !== 'game' || AE.game.phase !== 'play' || !window.BFT || window.BFT.tv, null, 8000), sv = await tv$(() => AE.game.saved);
    await tv$(() => { if (window.BFT && window.BFT.tv) AE.game.kill(window.BFT); });
    ok('Stopping a thief puts the TV back on the pallet', got && await waitFor(tv, sv => AE.state !== 'game' || AE.game.phase !== 'play' || AE.game.saved > sv || !window.BFT, sv, 3000)); }
  ok('Standing on a door pad rolls its shutter down and blocks the door', await waitFor(tv, () => { const g = AE.game; if (AE.state !== 'game' || g.phase !== 'play') return true; const f = g.F[3]; f.x = 0; f.z = -9.2; f.vx = f.vz = 0; f.inv = 5; f.down = false; f.hp = 100; return g.shutters[1].t > 0 && g.blocked(0, -10.75); }, null, 8000));
  await tv$(() => { const f = AE.game.F[3]; f.z = 2; f.inv = 1; });
  await tv$(() => { const f = AE.game.F[0]; f.ko = Math.max(f.ko, 19); });
  ok('Stopping 20 shoppers gets you promoted', await waitFor(tv, () => { if (AE.state !== 'game' || AE.game.phase !== 'play') return true; AE.game.F[0].idle = 0; return AE.game.F[0].rank >= 1; }, null, 12000));
  await tv$(() => { AE.game.F[4].idle = 99; });
  ok('A phone nobody touches goes on break: its weapon rests, so sleeping does not win the night', await waitFor(tv, () => AE.state !== 'game' || AE.game.phase !== 'play' || (AE.game.F[4].off === true && !AE.game.F[4].tg && !!document.querySelectorAll('.hud-blackfriday .crew div')[4].classList.contains('rest')), null, 6000));
  ok('The night moves on to 1 AM', await waitFor(tv, () => AE.state !== 'game' || AE.game.phase !== 'play' || AE.game.hour >= 1, null, 12000));
  // the boss wave: THE BIG SPENDER (the test URL holds her back with bfboss=999, so she comes when called)
  await tv$(() => { const g = AE.game; if (AE.state === 'game' && g.phase === 'play') { g.more(25); g.callBoss(); } });
  ok('BOSS WAVE: THE BIG SPENDER rolls in on her scooter, with her own health bar on the TV', await waitFor(tv, () => AE.state !== 'game' || AE.game.phase !== 'play' || (!!AE.game.boss && AE.game.boss.on && !!document.querySelector('.hud-blackfriday .boss.on')), null, 6000));
  { const h0 = await tv$(() => AE.game.boss ? AE.game.boss.hp : 0);
    ok('The crew\'s weapons wear her down', await waitFor(tv, h0 => { const g = AE.game, b = g.boss; if (AE.state !== 'game' || g.phase !== 'play' || !b || !b.on || b.fall) return true; const f = g.F[0]; f.idle = 0; b.x = Math.max(-14, Math.min(14, f.x + 2.6)); b.z = Math.max(-8, Math.min(8, f.z)); b.stun = 1; b.vx = b.vz = 0; return b.hp < h0; }, h0, 15000), h0); }
  await tv$(() => { const g = AE.game; if (AE.state === 'game' && g.phase === 'play') { const f = g.F[2]; f.inv = 0; f.hp = -1; } });
  await waitFor(tv, () => AE.state !== 'game' || AE.game.phase !== 'play' || AE.game.F[2].down, null, 3000);
  await tv$(() => { if (AE.state === 'game' && AE.game.phase === 'play') AE.game.bossHit(99999); });
  ok('Knock her over and the whole crew is back on its feet', await waitFor(tv, () => AE.state !== 'game' || AE.game.phase !== 'play' || (AE.game.bossOut === 1 && AE.game.F.every(f => !f.down && f.hp > 0)), null, 5000));
  { const back = await tv$(() => AE.game.boss ? AE.game.boss.i : -1);
    ok('After she is gone her place in the crowd goes to a plain shopper', back < 0 || await waitFor(tv, i => { const g = AE.game; if (AE.state !== 'game' || g.phase !== 'play') return true; const s = g.S[i]; if (!s.on) { g.spawn('coupon', 0, 'staff'); return false; } return !s.fall && !s.boss; }, back, 9000)); }
  await tv.screenshot({ path: 'tests/out/tv-blackfriday.png' });
  ok('BLACK FRIDAY draws in under 200 draw calls', (await draws()) < 200, await draws());
  ok('The store closes and the drinks card opens', await waitFor(tv, () => AE.state === 'drinks' && AE.card, null, 90000));
  { const r = await tv$(() => AE.card.rows.map(r => [r.take, r.give, !!r.win, /beat the boss/.test(r.note || '')])); ok('Going down is a sip; the top stopper hands out, and whoever hit the boss hardest hands out 2 more', r[1][0] >= 1 && r.some(x => x[2]) && r.filter(x => x[3]).length <= 1 && r.every(x => { const g = x[1] - (x[3] ? 2 : 0); return x[2] ? g === 1 || g === 3 : g === 0; }), JSON.stringify(r)); }
  await waitFor(tv, () => AE.card.phase === 'tally', null, 12000);
  }

  // ================= THE FLOOR IS QUESO =================
  if (section('queso')) {
  await play('queso');
  ok('THE FLOOR IS QUESO starts with everyone in the basement', await waitFor(tv, () => AE.state === 'game' && AE.game.def.id === 'queso' && AE.game.phase === 'play' && AE.game.F.every(f => f.y < 0.5 && !f.in), null, 20000));
  ok('Every phone gets a stick and JUMP', (await Promise.all(phones.map(p => waitFor(p, () => /JUMP/.test(document.querySelector('.bigb')?.textContent || ''))))).every(Boolean));
  await tapB(phones[0]);
  ok('JUMP jumps', await waitFor(tv, () => AE.game.F[0].y > 0.2 || AE.game.phase !== 'play', null, 6000));
  { const za = await phones[1].locator('#zl').boundingBox(), ax = za.x + za.width / 2, ay = za.y + za.height / 2, x0 = await tv$(() => AE.game.F[1].x);
    await phones[1].mouse.move(ax, ay); await phones[1].mouse.down(); await phones[1].mouse.move(ax + 60, ay, { steps: 4 });
    ok('The stick runs them across the floor', await waitFor(tv, x0 => AE.game.F[1].x > x0 + 1 || AE.game.phase !== 'play', x0, 8000)); await phones[1].mouse.up(); }
  await tv$(() => { const g = AE.game, f = g.F[2]; f.x = 5.5; f.z = 0.3; f.y = 0; f.kx = 0; g.F[3].x = 5.0; g.F[3].z = 0.3; g.F[3].y = 0; g.F[3].vx = 14; g.F[3].shoveCd = 0; });
  // keep the runner's speed up until it lands: one long frame on a busy machine would otherwise snap it back to the idle stick
  ok('Running into someone shoves them', await waitFor(tv, () => { const g = AE.game; if (g.F[2].kx > 1 || g.F[2].x > 6.2 || g.phase !== 'play') return true; if (g.F[3].x < g.F[2].x) g.F[3].vx = 14; return false; }, null, 6000));
  { // one thumb pushed right: through the doorway and up the stairs from wherever you stand
    await tv$(() => { const g = AE.game, f = g.F[4], seat = f.seat, was = AE.seats.ctl; Object.assign(f, { x: -0.6, y: 0, z: -0.8, vx: 0, vz: 0, vy: 0, kx: 0, kz: 0, ground: true }); AE.seats.ctl = s => s === seat ? { ...was(s), x: 1, y: 0 } : was(s); window.__qOff = () => { AE.seats.ctl = was; }; });
    ok('Pushing only RIGHT finds the doorway and climbs the stairs', await waitFor(tv, () => AE.game.F[4].y > 2.9 || AE.game.phase !== 'play', null, 15000) && await tv$(() => AE.game.phase === 'play'), await tv$(() => { const f = AE.game.F[4]; __qOff(); return [f.x, f.y, f.z].map(v => v.toFixed(1)).join(' '); })); }
  await tv.screenshot({ path: 'tests/out/tv-queso.png' });
  ok('Every dry climber is inside the picture', await waitFor(tv, () => { const g = AE.game, V = g.camera.position.clone(); return g.F.filter(f => !f.in).every(f => { V.set(f.x, f.y + f.head, f.z).project(g.camera); return Math.abs(V.x) < 1 && Math.abs(V.y) < 1; }); }, null, 6000));
  { const sm = await smallText(); ok("THE FLOOR IS QUESO's words on the TV read from the couch: none under 13 px", !sm.length, JSON.stringify(sm)); }
  ok('THE FLOOR IS QUESO draws in under 200 draw calls', (await draws()) < 200, await draws());
  ok('The cheese rises and turns someone into a bubble, with a POP button', await waitFor(tv, () => AE.state !== 'game' || AE.game.F.some(f => f.in), null, 60000) && await (async () => { const i = await tv$(() => AE.state === 'game' ? AE.game.F.findIndex(f => f.in) : -1); return i < 0 || await waitFor(phones[i], () => /POP/.test(document.getElementById('scr').textContent), null, 5000); })());
  ok('The climb ends and the drinks card opens', await waitFor(tv, () => AE.state === 'drinks' && AE.card, null, 60000));
  { const r = await tv$(() => AE.card.rows.map(r => [r.take, r.give, !!r.win])); ok('The cheese costs a sip; the last one dry hands out 2', r.filter(x => x[2]).length === 1 && r.every(x => x[2] ? x[1] === 2 && x[0] === 0 : x[0] === 1), JSON.stringify(r)); }
  await waitFor(tv, () => AE.card.phase === 'tally', null, 12000);
  }

  // ================= FIELD SOBRIETY =================
  if (section('sobriety')) {
  await play('sobriety');
  ok('FIELD SOBRIETY starts on the bodycam with seven suspects', await waitFor(tv, () => AE.state === 'game' && AE.game.def.id === 'sobriety' && AE.game.F.length === 7 && !!document.querySelector('.hud-sobriety .rec'), null, 20000));
  ok('One player gets the badge and three tests to pick from', await waitFor(tv, () => AE.state === 'game' && AE.game.phase === 'choose' && !!AE.game.cop && AE.game.offered.length === 3 && AE.game.sus.length === 6, null, 20000));
  { const ci = await tv$(() => AE.game.cop.i), pick = await tv$(() => AE.game.offered[1]), si = ci === 2 ? 3 : 2;
    ok("The cop's phone lists the tests", await waitFor(phones[ci], k => !!document.querySelector(`.opts button[data-id="t:${k}"]`), pick, 8000));
    await tapOpt(phones[ci], 't:' + pick).catch(() => { });
    ok('The test the cop picked is the one on the TV', await waitFor(tv, k => AE.game.test === k, pick, 6000), await tv$(() => AE.game.test));
    ok('Suspects get a stick and EXCUSE, the cop gets HEY!', await waitFor(phones[si], () => /EXCUSE/.test(document.getElementById('scr').textContent)) && await waitFor(phones[ci], () => /HEY!/.test(document.getElementById('scr').textContent)));
    await tapB(phones[si], await tv$(() => AE.game.TESTS[AE.game.test].btn ? 1 : 0));
    ok('EXCUSE puts words in their mouth on the TV', await waitFor(tv, () => document.querySelectorAll('.hud-sobriety .exc.on').length > 0, null, 6000));
    ok('Before the test starts the TV says how it is done', await waitFor(tv, k => document.querySelector('.hud-sobriety .say').textContent === AE.game.TESTS[k].how, pick, 6000));
    await waitFor(tv, () => AE.game.phase === 'go', null, 8000); await tapB(phones[ci], 0);
    ok("The cop's HEY! goes off on the TV", await waitFor(tv, () => AE.game.heys > 0 || AE.game.phase !== 'go', null, 5000) && await tv$(() => AE.game.heys > 0));
    ok('Doing nothing fails the test', await waitFor(tv, () => AE.state !== 'game' || AE.game.F.some(f => f.fails > 0), null, 30000));
    ok('The stamp lies on the suspect it is for', await waitFor(tv, () => { const f = AE.game.F.find(f => f.state === 'fail'), s = f && document.querySelectorAll('.hud-sobriety .stamp')[f.i]; if (!s || !s.classList.contains('fail')) return false; const r = s.getBoundingClientRect(), v = f.pivot.position.clone().project(AE.game.camera); return Math.abs((r.left + r.right) / 2 - (v.x * 0.5 + 0.5) * innerWidth) < innerWidth * 0.02; }, null, 8000));
    // the cop's phone lies still from here on: the penlight has to move by itself, or six idle phones pass
    await waitFor(tv, () => AE.game.phase === 'choose', null, 40000); await tv$(() => { const g = AE.game; if (!g.offered.includes('eyes')) g.offered[0] = 'eyes'; g.choose('eyes'); });
    ok('FOLLOW THE LIGHT cannot be passed by six phones that lie still, also when the cop is asleep', await waitFor(tv, () => AE.game.test === 'eyes' && AE.game.phase === 'verdict', null, 40000) && await tv$(() => AE.game.sus.every(f => f.state === 'fail')), await tv$(() => AE.game.F.map(f => f.state).join()));
    await tv.screenshot({ path: 'tests/out/tv-sobriety.png' });
    { const sm = await smallText(); ok("FIELD SOBRIETY's words on the TV read from the couch: none under 13 px", !sm.length, JSON.stringify(sm)); }
    ok('FIELD SOBRIETY draws in under 150 draw calls', (await draws()) < 150, await draws());
    ok('The badge goes to somebody else at the next stop', await waitFor(tv, c => AE.state !== 'game' || (AE.game.stop === 1 && !!AE.game.cop && AE.game.cop.i !== c), ci, 90000)); }
  ok('After the last stop the drinks card opens', await waitFor(tv, () => AE.state === 'drinks' && AE.card, null, 150000));
  { // a suspect is booked only when they fail every test at a stop, and idle phones do not fail every test kind, so a night can end with nobody booked
    const r = await tv$(() => AE.card.rows.map(r => { const m = /arrested (\d+) as the cop/.exec(r.note || ''); return [r.take, r.give, !!r.win, m ? +m[1] : -1]; })), cops = r.filter(x => x[3] >= 0);
    ok('Failed tests are sips; a cop hands out 1 per booking, and a cop who booked nobody drinks 1', r.reduce((a, x) => a + x[0], 0) >= 7 && cops.length > 0 && cops.every(x => x[3] > 0 ? x[1] === Math.min(3, x[3]) : x[1] === 0 && x[0] >= 1) && r.every(x => x[3] >= 0 || x[1] === 0), JSON.stringify(r)); }
  ok('The bodycam filter is gone afterwards', (await tv$(() => document.getElementById('cv').style.filter)) === '');
  await waitFor(tv, () => AE.card && AE.card.phase === 'tally', null, 12000);
  }

  // ================= GETAWAY VAN =================
  if (section('van')) {
  // two crews race: the even seats in the brown van (steer, gas, cash, horn), the odd in the green (steer, gas, cash)
  await play('van');
  ok('GETAWAY VAN starts: two vans, two crews, every job handed out', await waitFor(tv, () => AE.state === 'game' && AE.game.def.id === 'van' && AE.game.race && AE.game.R.length === 2 && AE.game.C.length === 7 && AE.game.jobs().join() === 'steer,steer,gas,gas,cash,cash,horn' && AE.game.crew(0).ids.join() === '0,2,4,6' && AE.game.crew(1).ids.join() === '1,3,5', null, 20000), await tv$(() => AE.game && AE.game.jobs && AE.game.jobs().join()));
  { const want = [['steer', p => !!document.getElementById('zl')], ['steer', p => !!document.getElementById('zl')], ['GAS', null], ['GAS', null], ['THROW CASH', null], ['THROW CASH', null], ['HONK', null]];
    ok('Every phone shows its own job', (await Promise.all(phones.map((p, i) => want[i][1] ? waitFor(p, want[i][1]) : waitFor(p, w => (document.querySelector('.bigb')?.textContent || '').includes(w), want[i][0])))).every(Boolean));
    ok('Each phone wears its van\'s colour', (await Promise.all(phones.map((p, i) => waitFor(p, bg => getComputedStyle(document.body).getPropertyValue('--pbg').trim().toUpperCase() === bg, i % 2 ? '#0F241C' : '#2A1A10')))).every(Boolean)); }
  ok('The TV shows a board for each van', await tv$(() => document.querySelectorAll('.hud-van.race .side').length === 2 && document.querySelectorAll('.hud-van .crew .grp').length === 2));
  await waitFor(tv, () => AE.game.phase === 'drive', null, 10000);
  { const g = phones[2].locator('.bigb'), g2 = phones[3].locator('.bigb'); await g.dispatchEvent('pointerdown', { pointerId: 40, pointerType: 'touch', bubbles: true }); await g2.dispatchEvent('pointerdown', { pointerId: 46, pointerType: 'touch', bubbles: true });
    ok('Holding GAS speeds that crew\'s van up', await waitFor(tv, () => AE.game.crew(0).v > 6 && AE.game.crew(1).v > 6, null, 8000), await tv$(() => AE.game.crew(0).v.toFixed(1) + ' / ' + AE.game.crew(1).v.toFixed(1)));
    const za = await phones[0].locator('#zl').boundingBox(), ax = za.x + za.width / 2, ay = za.y + za.height / 2, l0 = await tv$(() => AE.game.crew(0).lat);
    await phones[0].mouse.move(ax, ay); await phones[0].mouse.down(); await phones[0].mouse.move(ax + 60, ay, { steps: 4 });
    ok('The STEER phone\'s stick steers its van', await waitFor(tv, l0 => AE.game.crew(0).lat > l0 + 0.6 || AE.game.phase !== 'drive', l0, 8000)); await phones[0].mouse.up();
    await tapB(phones[4], 0, 41);
    ok('THROW CASH drops money on the road behind', await waitFor(tv, () => AE.game.crew(0).loot < 1000000 && AE.game.piles.some(p => p.on), null, 6000));
    await tapB(phones[6], 0, 42);
    ok('HONK honks', await waitFor(tv, () => AE.game.C[6].honks >= 1, null, 6000));
    const b = phones[0].locator('.bigb'); await b.dispatchEvent('pointerdown', { pointerId: 43, pointerType: 'touch', bubbles: true });
    ok('A crew with no brake player: the driver\'s button is BRAKE, and holding it stops the van', (await phones[0].locator('.bigb').textContent()).includes('BRAKE') && await waitFor(tv, () => AE.game.crew(0).brake && AE.game.crew(0).v < 3, null, 8000)); await b.dispatchEvent('pointerup', { pointerId: 43, pointerType: 'touch', bubbles: true });
    await tv$(() => { const [a, b] = AE.game.R; b.van.d = a.van.d; b.van.lat = a.van.lat + 1; b.van.lv = -3; });
    ok('Two vans side by side trade paint: they bounce apart', await waitFor(tv, () => { const [a, b] = AE.game.R; return Math.abs(a.van.lat - b.van.lat) > 2 || Math.abs(a.van.d - b.van.d) > 4.4; }, null, 4000));
    await g.dispatchEvent('pointerup', { pointerId: 40, pointerType: 'touch', bubbles: true }); await g2.dispatchEvent('pointerup', { pointerId: 46, pointerType: 'touch', bubbles: true }); }
  await tv.screenshot({ path: 'tests/out/tv-van.png' });
  ok('GETAWAY VAN draws in under 200 draw calls', (await draws()) < 200, await draws());
  await tv$(() => { const [a, b] = AE.game.R; b.van.d = a.van.d + 60; });
  ok('One van far ahead: the TV splits, and each crew still sees its own van', await waitFor(tv, () => AE.game.split && AE.game.seen().join() === 'true,true', null, 6000));
  { // a yellow sign for each van, on its own half (only the van in front had one, in the middle of both pictures)
    await tv$(() => { for (const k of AE.game.R) k.van.v = 0; const g = AE.game, e = g.events.find(e => e.k === 'block' && !e.hit) || g.events.find(e => !e.hit) || g.events[0]; if (e) { e.hit = e.warned = false; /* (the van sent 60 m ahead may have landed in the only one) */ g.R[0].van.d = e.d - 30; g.R[1].van.d = e.d + 30; } });
    ok('Split: the van at the back gets its own warning, on its own half', await waitFor(tv, () => AE.game.split && !!document.querySelector('.hud-van .warn.on.h0'), null, 6000), await tv$(() => [AE.game.split, AE.game.R.map(k => k.van.d.toFixed(0)), AE.game.events.map(e => e.k + ' ' + e.d.toFixed(0) + (e.hit ? ' hit' : '')), [...document.querySelectorAll('.hud-van .warn')].map(e => e.className)].join(' | '))); }
  { const sm = await smallText(); ok("GETAWAY VAN's words on the TV read from the couch: none under 13 px", !sm.length, JSON.stringify(sm)); }
  { // a car the van hits is knocked onto the shoulder and stays there (it used to roll on, upside down, and the van drove through it)
    const ok1 = await tv$(() => { const g = AE.game, v = g.R[0].van, t = g.traffic.find(t => !t.wreck); if (!t) return false; Object.assign(t, { d: v.d + 3, lat: v.lat + 0.6, want: v.lat + 0.6 }); window.__car = t; return true; });
    ok('A car the van hits ends up on the shoulder, and stays', ok1 && await waitFor(tv, () => __car.wreck > 0 && __car.v === 0 && Math.abs(__car.lat) > AE.game.half + 0.5, null, 10000), await tv$(() => window.__car && JSON.stringify(__car))); }
  await tv$(() => { const [a, b] = AE.game.R; b.van.d = a.van.d + 6; });
  ok('...and back together they share one picture again', await waitFor(tv, () => !AE.game.split && AE.game.seen().join() === 'true,true', null, 6000));
  await tv$(() => { AE.game.R[1].van.d = 2; AE.game.R[0].van.d = 20; AE.game.endLeg(0); });
  ok('The first van to the end of a leg starts the next one ahead, and the jobs swap', await waitFor(tv, () => AE.game.leg === 1 && AE.game.jobs()[0] === 'gas' && AE.game.crew(0).d > AE.game.crew(1).d + 10, null, 6000) && await waitFor(phones[0], () => /GAS/.test(document.querySelector('.bigb')?.textContent || ''), null, 6000), await tv$(() => AE.game.jobs().join() + ' ' + AE.game.crew(0).d.toFixed(0) + '/' + AE.game.crew(1).d.toFixed(0)));
  await waitFor(tv, () => AE.game.phase === 'drive', null, 8000);
  { // the highway: a motorbike cop alongside the brown van, a dye pack in its bag, a spike strip ahead
    const jobs = await tv$(() => AE.game.jobs()), horn = jobs.findIndex((j, i) => j === 'horn' && i % 2 === 0), cash = jobs.findIndex((j, i) => j === 'cash' && i % 2 === 0);
    await tv$(() => { const g = AE.game, v = g.R[0].van, c = g.cops.find(c => c.kind === 'bike'); Object.assign(c, { on: true, tk: g.R[0], stop: 0, d: v.d - 1, lat: v.lat + 2.3, v: v.v }); c.root.visible = true; });
    await tapB(phones[horn], 0, 44);
    ok('HONK at a motorbike cop and he falls off', await waitFor(tv, () => AE.game.cops.some(c => c.kind === 'bike' && c.stop > 0 && c.why === 'honk'), null, 6000));
    await tv$(() => AE.game.startDye(0)); await tapB(phones[cash], 0, 45);
    ok('A dye pack in the bag: THROW CASH throws it out first, as blue money', await waitFor(tv, () => !AE.game.crew(0).dye && AE.game.piles.some(p => p.on && p.blue), null, 6000));
    const sp = await tv$(() => { const g = AE.game, v = g.R[0].van, e = g.events.find(e => e.k === 'spikes' && !e.hit); if (!e) return false; v.d = e.d - 4; v.lat = (e.a + e.b) / 2; v.v = 10; return true; });
    if (sp) ok('Driving over a spike strip blows a tyre', await waitFor(tv, () => AE.game.R[0].van.flat > 0, null, 6000)); }
  { const l0 = await tv$(() => AE.game.crew(0).loot); await tv$(() => AE.game.bust(0));
    ok('Heat full in a race: the cops box the van in, and its phones say a tap pays faster', await waitFor(tv, () => AE.game.crew(0).box, null, 4000) && await tv$(() => AE.game.R[0].M.every(c => /TAP TO PAY/.test(c.msg)) || !AE.game.crew(0).box));
    ok('...and a $200,000 bribe gets it back out', await waitFor(tv, l0 => !AE.game.crew(0).box && !AE.game.crew(0).out && AE.game.crew(0).loot === l0 - 200000 && AE.game.phase === 'drive', l0, 10000), await tv$(() => JSON.stringify(AE.game.crew(0)))); }
  await tv$(() => AE.game.bust(1, true));
  ok('Busted with no way out: the green crew is out, the brown van races on', await waitFor(tv, () => AE.game.crew(1).out === 'busted' && AE.game.phase === 'drive', null, 5000) && (await Promise.all([1, 3, 5].map(i => waitFor(phones[i], () => /BUSTED/.test(document.body.textContent), null, 5000)))).every(Boolean));
  await tv$(() => AE.game.endLeg(0)); await waitFor(tv, () => AE.game.leg === 2 && AE.game.phase === 'drive', null, 8000);
  ok('The busted van sits out the next leg', await tv$(() => AE.game.leg === 2 && !AE.game.R[1].van.root.visible));
  await tv$(() => AE.game.endLeg(0));
  ok('The brown van gets to the boat first: the end credits roll', await waitFor(tv, () => AE.game && AE.game.winner === AE.game.R[0] && AE.game.credits, null, 6000));
  ok('Race over: the drinks card opens', await waitFor(tv, () => AE.state === 'drinks' && AE.card, null, 30000));
  { const r = await tv$(() => AE.card.rows.map(r => [r.take, r.give, !!r.win])), w = r.filter(x => x[2]), l = r.filter(x => !x[2]);
    ok('The brown crew wins and its MVP hands out 3; the busted green crew drinks, its driver 2', w.length === 4 && w.reduce((a, x) => a + x[1], 0) === 3 && w.every(x => x[0] === 0) && l.length === 3 && l.map(x => x[0]).sort().join() === '1,1,2', JSON.stringify(r)); }
  }
  // ================= BIG DUMB ROBOT =================
  if (section('robot')) {
  await tally();
  await play('robot');
  ok('BIG DUMB ROBOT starts: seven pilots on seven different parts', await waitFor(tv, () => AE.state === 'game' && AE.game.def.id === 'robot' && AE.game.ready && AE.game.phase === 'job' && new Set(AE.game.C.map(c => c.name)).size === 7, null, 25000), await tv$(() => AE.game && AE.game.C && AE.game.C.map(c => c.name).join()));
  ok('Every phone gets a stick and its part\'s button', (await Promise.all(phones.map(p => waitFor(p, () => !!document.getElementById('zl') && /GRAB|STOMP|LASER|DANCE|HONK/.test(document.querySelector('.bigb')?.textContent || ''))))).every(Boolean));
  { const sm = await smallText(); ok("BIG DUMB ROBOT's words on the TV read from the couch: none under 13 px", !sm.length, JSON.stringify(sm)); }
  ok("Its clouds leave everybody's shared paint alone (it lost its fog here, for every game of the rest of the night)", await tv$(() => { let n = 0, bad = 0; AE.game.C[0].ch.root.traverse(m => { if (m.isMesh) { n++; if (m.material.fog === false) bad++; } }); return n > 0 && !bad; }));
  { const arm = await tv$(() => AE.game.C.findIndex(c => c.role.s === 'larm')), za = await phones[arm].locator('#zl').boundingBox(), ax = za.x + za.width / 2, ay = za.y + za.height / 2, u0 = await tv$(() => AE.game.HANDS[0].u);
    await phones[arm].mouse.move(ax, ay); await phones[arm].mouse.down(); await phones[arm].mouse.move(ax + 60, ay, { steps: 4 });
    ok('The LEFT ARM\'s stick slides its claw', await waitFor(tv, u0 => AE.game.HANDS[0].u > u0 + 0.6, u0, 8000)); await phones[arm].mouse.up(); await tv.waitForTimeout(300);
    await tv$(() => AE.game.under(0, 3)); await tv.waitForTimeout(500); await tapB(phones[arm], 0, 41);
    ok('GRAB drops the claw and picks up what is under it', await waitFor(tv, () => { const h = AE.game.HANDS[0].hold; return h && h.k === 'item'; }, null, 6000));
    ok('...and that phone\'s button turns into LET GO', await waitFor(phones[arm], () => /LET GO/.test(document.querySelector('.bigb')?.textContent || ''), null, 6000));
    await tv$(() => AE.game.overPlate(0)); await tv.waitForTimeout(500); await tapB(phones[arm], 0, 42);
    for (let t = 0; t < 2 && !await waitFor(tv, () => AE.game.items[3].on, null, 5000); t++) { // retry: a lost tap, or it bounced off the plate
      if (await waitFor(tv, () => AE.game.items[3].on, null, 1500)) break; // a late tap that landed after all
      if (!await tv$(() => !!AE.game.HANDS[0].hold)) { await tv$(() => AE.game.under(0, 3)); await tv.waitForTimeout(500); await tapB(phones[arm], 0, 47 + t); await waitFor(tv, () => !!AE.game.HANDS[0].hold, null, 3000); }
      await tv$(() => AE.game.overPlate(0)); await tv.waitForTimeout(500); await holdB(phones[arm], 0, 46 + t * 3); }
    ok('Let go over the plate and it goes in the sandwich', await waitFor(tv, () => AE.game.items[3].on, null, 8000), await tv$(() => { const it = AE.game.items[3], t = it.body.translation(), v = it.body.linvel(), h = AE.game.HANDS[0]; return JSON.stringify({ t, v, by: !!it.by, hold: !!h.hold, h: [h.x, h.y, h.z, h.vx, h.vz], job: AE.game.job, phase: AE.game.phase, drop: h.drop, on: AE.game.C[1] && AE.seats.list.map(s => (s.on ? 1 : 0) + ':' + JSON.stringify(KIT.couch.pad(s.id)?._cnt) + ':' + KIT.couch.pad(s.id)?._b + ':' + Math.round(performance.now() - (KIT.couch.pad(s.id)?.seen || 0))).join(' '), role: AE.game.C.map(c => c.role.s + '/' + c.role.b).join() }); }) + ' phone: ' + await phones[arm].evaluate(() => [...document.querySelectorAll('.bigb')].map(b => b.dataset.i + ':' + b.textContent).join('|') + ' scr=' + (document.getElementById('scr')?.textContent || '').slice(0, 80))); }
  await tv$(() => AE.game.skip(true));
  ok('A finished job moves on to the dog', await waitFor(tv, () => AE.game.job === 1 && AE.game.phase === 'job', null, 10000));
  { // (the dog is held where the claw is: nobody touches a stick, so the claw only lies on him)
    const p = await tv$(async () => { const G = AE.game, d = G.dog, h = G.HANDS[0]; d.pet = 0; let over = 0; for (let i = 0; i < 12; i++) { Object.assign(d, { x: h.x, z: h.z, y: 0, st: 'sit', t: 5 }); await new Promise(r => requestAnimationFrame(r)); if (d.over > 0) over++; } return [d.pet, over]; });
    ok('A claw that only rests on the dog is not petting him: somebody has to move it', p[0] === 0 && p[1] > 0, JSON.stringify(p)); }
  { const arm = await tv$(() => AE.game.C.findIndex(c => c.role.s === 'larm')), u0 = await tv$(i => { AE.game.HANDS[0].u = -3.5; AE.game.C[i].seat.on = false; return -3.5; }, arm);
    ok("A phone that drops out: the autopilot moves its arm, and its place on the desk says so", await waitFor(tv, u => Math.abs(AE.game.HANDS[0].u - u) > 0.5 && document.querySelectorAll('.hud-robot .slot.off').length === 1, u0, 8000), await tv$(() => AE.game.HANDS[0].u));
    await tv$(i => { AE.game.C[i].seat.on = true; }, arm); ok('...and it hands the arm back when the phone returns', await waitFor(tv, () => !document.querySelector('.hud-robot .slot.off'), null, 5000)); }
  { const horn = await tv$(() => AE.game.C.findIndex(c => c.role.b === 'horn')); await tapB(phones[horn], 0, 43);
    ok('HONK makes the dog come running', await waitFor(tv, () => ['come', 'sit'].includes(AE.game.dog.st), null, 6000)); }
  { const head = await tv$(() => AE.game.C.findIndex(c => c.role.b === 'head')); const l0 = await tv$(() => AE.game.lasers); await tapB(phones[head], 0, 44);
    if (!await waitFor(tv, l0 => AE.game.lasers > l0, l0, 3000)) await tapB(phones[head], 0, 45); // one retry on a lost tap
    ok('LASER fires the eye beams', await waitFor(tv, l0 => AE.game.lasers > l0, l0, 6000)); }
  { const r = await tv$(() => AE.game.glitch(1, 'JAMMED')); ok('A glitch jams one pilot and the TV flashes MALFUNCTION', r === 'JAMMED' && await waitFor(tv, () => document.querySelector('.hud-robot .glitch.on') && document.querySelectorAll('.hud-robot .slot.bad').length === 1, null, 3000)); }
  ok('A hydrant breaks once: one that is gone is not billed again', await tv$(() => { const G = AE.game, h = G.hyds[1]; G.breakHyd(h); h.broke = 0; const d = G.rep.damage; G.breakHyd(h); return G.rep.damage === d; }));
  { const d0 = await tv$(() => AE.game.rep.damage); await tv$(() => AE.game.breakHyd(AE.game.hyds[0]));
    ok('A broken hydrant goes on the damage bill', await waitFor(tv, d0 => AE.game.rep.damage > d0 && /\$[1-9]/.test(document.querySelector('.hud-robot .bill b')?.textContent || ''), d0, 3000)); }
  await tv.screenshot({ path: 'tests/out/tv-robot.png' });
  ok('BIG DUMB ROBOT draws in under 200 draw calls', (await draws()) < 200, await draws());
  await tv$(() => AE.game.skip(true));
  ok('Then the bus comes up the road', await waitFor(tv, () => AE.game.job === 2 && AE.game.phase === 'job', null, 10000) && await waitFor(tv, x => AE.game.bus.x > x + 3, await tv$(() => AE.game.bus.x), 8000));
  ok('Nobody grabs the bus, the job fails, and the drinks card opens', await waitFor(tv, () => AE.state === 'drinks' && AE.card, null, 60000));
  { const r = await tv$(() => AE.card.rows.map(r => [r.take, r.give, !!r.win])); ok('One failed job: everybody drinks 1, nobody wins', r.length === 7 && r.every(x => x[0] === 1 && x[1] === 0 && !x[2]), JSON.stringify(r)); }
  }
  // ================= PALLBEARERS =================
  if (section('pallbearers')) {
  await tally();
  await play('pallbearers');
  ok('PALLBEARERS starts: seven pallbearers lift the coffin, physics loaded', await waitFor(tv, () => AE.state === 'game' && AE.game.def.id === 'pallbearers' && AE.game.F.length === 7 && AE.game.phase === 'climb' && AE.game.ready, null, 20000));
  ok('Every phone gets a stick and DIG IN', (await Promise.all(phones.map(p => waitFor(p, () => /DIG IN/.test(document.querySelector('.bigb')?.textContent || ''))))).every(Boolean));
  { const sm = await smallText(); ok("PALLBEARERS's words on the TV read from the couch: none under 13 px", !sm.length, JSON.stringify(sm)); }
  { const za = await phones[1].locator('#zl').boundingBox(), ax = za.x + za.width / 2, ay = za.y + za.height / 2, lat0 = await tv$(() => AE.game.lat);
    await phones[1].mouse.move(ax, ay); await phones[1].mouse.down(); await phones[1].mouse.move(ax + 45, ay - 45, { steps: 4 });
    ok('Pushing the stick up makes the crew climb harder', await waitFor(tv, () => AE.game.push > 0.05 || AE.game.phase !== 'climb', null, 6000));
    ok('Leaning right steers the coffin right', await waitFor(tv, l => AE.game.lat > l + 0.15 || AE.game.phase !== 'climb', lat0, 8000), JSON.stringify(await tv$(() => [AE.game.lat, AE.game.phase])));
    ok('...and the camera drifts after it (the line that does it was cut off by a comment: the camera never left the middle of the path)', await waitFor(tv, () => (AE.game.lat > 0.15 && AE.game.camera.position.x > 0.25 * AE.game.lat) || AE.game.phase !== 'climb', null, 8000), JSON.stringify(await tv$(() => [AE.game.camera.position.x, AE.game.lat])));
    await phones[1].mouse.up(); }
  { const sv = await tv$(() => AE.game.F[2].saves); await tv$(() => AE.game.slip(2)); await tapB(phones[2], 0, 41);
    ok('A slip buzzes the phone, and DIG IN in time saves it', await waitFor(tv, n => AE.game.F[2].saves > n || AE.game.phase !== 'climb', sv, 5000)); }
  { const sl = await tv$(() => AE.game.F[3].slips); await tv$(() => { const f = AE.game.F[3]; f.plant = f.brace = f.rockT = 0; f.fallT = 0; f.slipT = 0; AE.game.slip(3); });
    ok('Missing DIG IN is a slip (a sip), and the coffin tips', await waitFor(tv, n => AE.game.F[3].slips > n || AE.game.phase !== 'climb', sl, 5000)); }
  { const z0 = await tv$(() => { const k = AE.game.rock(AE.game.lat, AE.game.s + 8, 0.6); return k ? k.body.translation().z : null; });
    ok('Rocks roll down the mountain (Rapier)', z0 !== null && await waitFor(tv, z => AE.game.rocks.some(k => k.body.translation().z > z + 1.5) || AE.game.F.some(f => f.hits > 0), z0, 6000), z0); }
  // (a rock straight at a carrier: their phone turns red, since an iPhone cannot buzz, and DIG IN in time makes it bounce off)
  { let red = false, ok1 = false; for (let i = 0; i < 4 && !ok1; i++) {
      const [sv, w] = await tv$(() => { const G = AE.game, w = G.F.indexOf([...G.F].sort((a, b) => a.pz - b.pz)[0]), f = G.F[w]; for (const x of G.F) x.slipT = x.fallT = x.hitCd = 0; if (G.phase === 'climb') G.rock(f.px, -f.pz + 11, 0.5); return [f.saves, w]; });
      red = await waitFor(phones[w], () => /NOW/.test(document.querySelector('.bigb')?.textContent || ''), null, 5000) || red; await tapB(phones[w], 0, 41);
      ok1 = await waitFor(tv, ([n, w]) => AE.game.F[w].saves > n, [sv, w], 4000); await waitFor(tv, () => AE.game.phase === 'climb', null, 8000); }
    ok('A rock on its way turns that phone red, and DIG IN in time makes it bounce off', red && ok1, JSON.stringify([red, ok1])); }
  ok('...and the phones go back to normal', (await Promise.all(phones.map(p => waitFor(p, () => !/NOW/.test(document.querySelector('.bigb')?.textContent || ''), null, 20000)))).every(Boolean));
  await tv.screenshot({ path: 'tests/out/tv-pallbearers.png' });
  ok('PALLBEARERS draws in under 200 draw calls', (await draws()) < 200, await draws());
  { const c0 = await tv$(() => { const c = AE.game.clock; AE.game.s = AE.game.CP[1] + 0.5; return c; });
    ok('Reaching THE GOAT PASS is a rest stop: leg 2, and 15 more seconds on the clock', await waitFor(tv, c => AE.game.leg === 1 && AE.game.clock > c + 10, c0, 6000), JSON.stringify(await tv$(() => [AE.game.leg, AE.game.clock, AE.game.s]))); }
  // (a goat walks across in front of the front pair; another one if it misses)
  ok('A goat walks across the pass and headbutts a pallbearer (a sip)', await waitFor(tv, () => { const G = AE.game; if (G.phase === 'climb' && !G.goats.some(g => g.on)) G.goat(-G.F[0].pz + 0.7, 1); return G.F.some(f => f.goats > 0); }, null, 15000));
  // (its head went on tossing for the rest of the climb: the line that wears the toss off stood behind a remark. A goat held where it stands, so it is still there to look at)
  { await tv$(() => { const G = AE.game, g = G.goats.find(g => g.on) || G.goat(G.s + 20, 1); window.__goat = g; g.stand = 9; g.stop = g.x; g.bump = 0.4; });
    ok('...and the goat stops tossing its head when the butt is over', await waitFor(tv, () => window.__goat.bump === 0, null, 6000), await tv$(() => window.__goat.bump));
    await tv$(() => { const g = window.__goat; g.stand = 0; if (!g.hit.size) { g.on = false; g.g.visible = false; } }); }
  { const [l0, dir] = await tv$(() => { const d = AE.game.lat > 0 ? -1 : 1; AE.game.gust(d); return [AE.game.lat, d]; });
    ok('A gust of wind shoves the coffin sideways', await waitFor(tv, ([l, d]) => d * (AE.game.lat - l) > 0.4, [l0, dir], 5000), JSON.stringify(await tv$(() => [AE.game.lat, AE.game.wind]))); }
  await waitFor(tv, () => AE.game.wind.blow <= 0 && AE.game.phase === 'climb', null, 6000);
  { const t0 = await tv$(() => { AE.game.tilt = 0; AE.game.roll(1); return AE.game.tilt; });
    ok('Grampa rolls over in the box: the lid rattles, then the GRAMPA-O-METER kicks his way', await waitFor(tv, t => AE.game.tilt > t + 0.15 || AE.game.phase === 'drop', t0, 5000)); }
  await waitFor(tv, () => AE.game.phase === 'climb', null, 12000);
  { const z0 = await tv$(() => { if (AE.game.phase === 'climb') AE.game.tilt = 1.2; return AE.game.coffinZ(); });
    ok('Tipping the GRAMPA-O-METER drops him, and he slides back down', await waitFor(tv, z => AE.game.phase === 'drop' && AE.game.coffinZ() > z + 1, z0, 6000));
    ok('...and the crew picks him up again', await waitFor(tv, () => AE.game.phase === 'climb' && AE.game.drops >= 1, null, 12000));
    ok('...never further back than the last rest stop', await tv$(() => AE.game.s >= AE.game.CP[1] - 0.01), await tv$(() => [AE.game.s, AE.game.CP[1]].join(' '))); }
  // (carry them to the top: put the coffin just below the grave whenever they are climbing, in case he gets dropped again)
  ok('At the top they lower him in, and the eulogy hands out awards', await waitFor(tv, () => { if (AE.state === 'game' && AE.game && AE.game.phase === 'climb') AE.game.s = Math.max(AE.game.s, AE.game.TOP - 0.2); return /STEADIEST PALLBEARER/.test(document.querySelector('.hud-pallbearers .pb-eulogy.on')?.textContent || ''); }, null, 40000));
  ok('Reaching the grave opens the drinks card', await waitFor(tv, () => AE.state === 'drinks' && !!AE.card, null, 20000));
  { const r = await tv$(() => AE.card.rows.map(r => [r.take, r.give, !!r.win])); ok('A drop costs everyone a sip, plus a toast; the steadiest hands out 2', r.every(x => x[0] >= 2 && x[2]) && r.filter(x => x[1] === 2).length === 1, JSON.stringify(r)); }
  ok('The black and white filter is gone afterwards', (await tv$(() => document.getElementById('cv').style.filter)) === '');
  }
  // ================= HIGHJACK =================
  if (section('highjack')) {
  await tally();
  await play('highjack');
  ok('HIGHJACK starts: seven in tactical gear by the door, red light on', await waitFor(tv, () => AE.state === 'game' && AE.game.def.id === 'highjack' && AE.game.sc === 'drop' && AE.game.C.length === 7, null, 25000));
  ok('Every phone gets one big JUMP button', (await Promise.all(phones.map(p => waitFor(p, () => /JUMP/.test(document.querySelector('.bigb')?.textContent || ''))))).every(Boolean));
  await waitFor(tv, () => AE.game.S.lit === 'green', null, 8000); await tapB(phones[0], 0, 41);
  ok('JUMP on the green light: out the door', await waitFor(tv, () => AE.game.C[0].jumpT >= 0 && !AE.game.C[0].s.booted, null, 6000));
  ok('Wait too long and the Sarge boots you out', await waitFor(tv, () => AE.game.C[6].s.booted, null, 10000));
  ok('Freefall: every phone gets a stick and PULL', await waitFor(tv, () => AE.game.sc === 'fall', null, 15000) && (await Promise.all(phones.map(p => waitFor(p, () => !!document.getElementById('zl') && /PULL/.test(document.querySelector('.bigb')?.textContent || ''))))).every(Boolean));
  { const za = await phones[1].locator('#zl').boundingBox(), ax = za.x + za.width / 2, ay = za.y + za.height / 2, x0 = await tv$(() => AE.game.C[1].x);
    await phones[1].mouse.move(ax, ay); await phones[1].mouse.down(); await phones[1].mouse.move(ax + 60, ay, { steps: 4 });
    ok('The stick steers your skydiver', await waitFor(tv, x => AE.game.C[1].x > x + 0.8 || AE.game.C[1].land, x0, 8000)); await phones[1].mouse.up(); }
  await tv$(() => { const c = AE.game.C[3], m = AE.game.cash[0]; c.a = 90; c.stun = 0; c.chute = false; Object.assign(m, { x: c.x, z: c.z, h: 89, got: 0 }); });
  ok('Flying into the money in the air puts it in the box office', await waitFor(tv, () => AE.game.C[3].s.cash > 0, null, 6000));
  await tv$(() => { const c = AE.game.C[2]; if (!c.land) { c.a = 24; c.stun = 0; } }); await tapB(phones[2], 0, 42);
  ok('PULL at the green line opens the chute', await waitFor(tv, () => AE.game.C[2].chute, null, 6000));
  await tv$(() => AE.game.goto('roof'));
  ok('On the roof: every phone gets a stick and HOLD ON', (await Promise.all(phones.map(p => waitFor(p, () => /HOLD ON/.test(document.querySelector('.bigb')?.textContent || ''))))).every(Boolean));
  { // (stick held toward the hatch against the wind, like a player would, and no gusts while the test is at it)
    const za = await phones[3].locator('#zl').boundingBox(), ax = za.x + za.width / 2, ay = za.y + za.height / 2;
    await phones[3].mouse.move(ax, ay); await phones[3].mouse.down(); await phones[3].mouse.move(ax + 60, ay, { steps: 4 });
    await tv$(() => { const c = AE.game.C[3]; AE.game.S.gust.at = 1e9; c.x = AE.game.HATCH; c.st = 'crawl'; });
    ok('At the hatch the button turns into PLANT!', await waitFor(phones[3], () => /PLANT/.test(document.querySelector('.bigb')?.textContent || ''), null, 6000));
    await tapB(phones[3], 0, 43);
    ok('Mashing PLANT! plants the bomb', await waitFor(tv, () => AE.game.S.plant >= 1, null, 6000));
    await tv$(() => { const S = AE.game.S; S.plant = Math.max(S.plant, S.need - 1); }); await tv.waitForTimeout(150); await tapB(phones[3], 0, 44);
    ok('...three beeps, the hatch blows, and the crew drops into the cargo hold', await waitFor(tv, () => AE.game.S.armed >= 0, null, 6000) && await waitFor(tv, () => AE.game.sc === 'hold', null, 15000));
    await phones[3].mouse.up(); }
  ok('In the hold every phone gets PUNCH', (await Promise.all(phones.map(p => waitFor(p, () => /PUNCH/.test(document.querySelector('.bigb')?.textContent || ''))))).every(Boolean));
  { await waitFor(tv, () => AE.game.goons.some(g => g.st === 'walk'), null, 10000);
    const hit = async () => { await tv$(() => { const g = AE.game.goons.find(g => g.st === 'walk' || g.st === 'stun' || g.st === 'cool' || g.st === 'wind'), c = AE.game.C[4]; if (g) { c.x = g.x - 0.9; c.z = g.z; c.stun = 0; } }); await tapB(phones[4], 0, 45); await tv.waitForTimeout(350); };
    for (let i = 0; i < 4 && !(await tv$(() => AE.game.C[4].s.kos > 0)); i++) await hit();
    ok('A punch knocks a goon flying', await waitFor(tv, () => AE.game.C[4].s.kos > 0, null, 4000)); }
  await tv$(() => AE.game.goto('door'));
  { await waitFor(phones[5], () => /HOLD ON/.test(document.querySelector('.bigb')?.textContent || ''), null, 6000);
    await waitFor(tv, () => AE.game.S.open >= 0, null, 8000); await tv$(() => { const c = AE.game.C[5]; if (c.st === 'hold') { c.x = 10; c.z = 3.9; c.grip = 1; } }); // (the far corner, so the test has time)
    await tapB(phones[5], 0, 46);
    ok('The cargo door blows: HOLD ON! tightens your grip', await waitFor(tv, () => AE.game.C[5].k.gT >= 0, null, 4000), await tv$(() => [AE.game.C[5].st, AE.game.C[5].grip])); }
  await tv$(() => AE.game.goto('aisle'));
  { await waitFor(phones[6], () => /SHOOT/.test(document.querySelector('.bigb')?.textContent || ''), null, 6000);
    const za = await phones[6].locator('#zl').boundingBox(), ax = za.x + za.width / 2, ay = za.y + za.height / 2, h0 = await tv$(() => AE.game.C[6].hx);
    await phones[6].mouse.move(ax, ay); await phones[6].mouse.down(); await phones[6].mouse.move(ax + 60, ay, { steps: 4 });
    ok('The aisle: your stick moves your crosshair', await waitFor(tv, h => AE.game.C[6].hx > h + 40, h0, 6000)); await phones[6].mouse.up();
    await tapB(phones[6], 0, 50);
    ok('...and SHOOT fires', await waitFor(tv, () => AE.game.C[6].k.cd > 0, null, 4000)); }
  await tv.screenshot({ path: 'tests/out/tv-highjack.png' });
  ok('HIGHJACK draws in under 200 draw calls', (await draws()) < 200, await draws());
  await tv$(() => AE.game.goto('boss'));
  { await waitFor(tv, () => AE.game.S.B && AE.game.S.B.st === 'walk', null, 10000);
    await tv$(() => { const B = AE.game.S.B, c = AE.game.C[0]; B.hp = 1; B.summon = []; B.st = 'dazed'; B.t = 0; c.x = B.x - Math.sin(B.face) * 1.0; c.z = B.z - Math.cos(B.face) * 1.0; c.stun = 0; c.inv = 0; });
    await tapB(phones[0], 0, 51);
    ok('The General goes down and every phone gets NOW!', await waitFor(tv, () => !!AE.game.S.qte, null, 5000) && (await Promise.all(phones.map(p => waitFor(p, () => /NOW/.test(document.querySelector('.bigb')?.textContent || ''), null, 5000)))).every(Boolean));
    // (Seven phones have 6 s to press in a test, and the General flies for two: a slow machine could use up the first before
    // the seventh tap, and miss the second while the taps were still going out. So the window is held open here, and the
    // page itself watches for the flight.)
    await tv$(() => { const G = AE.game; G.S.qte.t0 = 1e9; window.__kick = 0; const iv = setInterval(() => { const S = G.S; if (S && S.won && S.B && (S.B.st === 'fly' || S.B.st === 'out')) { window.__kick = 1; clearInterval(iv); } }, 50); setTimeout(() => clearInterval(iv), 120000); });
    await Promise.all(phones.map((p, i) => tapB(p, 0, 60 + i)));
    ok('All seven at once: the super kick sends him out the window', await waitFor(tv, () => window.__kick === 1 && AE.game.C.every(c => c.s.finish === 1), null, 8000), await tv$(() => JSON.stringify({ flew: window.__kick, pressed: AE.game.S.qte && AE.game.S.qte.got.size, finish: AE.game.C.map(c => c.s.finish | 0).join(''), wentDark: AE.darks }))); }
  await tv$(() => AE.game.goto('end'));
  ok('The President takes ONE question: every phone gets three to pick from', await waitFor(tv, () => AE.game.S.ph === 'ask', null, 30000) && (await Promise.all(phones.map(p => waitFor(p, () => document.querySelectorAll('.opts button').length === 3, null, 6000)))).every(Boolean));
  for (const p of phones) await p.locator('.opts button').first().click({ timeout: 8000 });
  ok('He answers, then asks the crew who should drink: every phone points at somebody', await waitFor(tv, () => AE.game.S.ph === 'vote', null, 20000) && (await Promise.all(phones.map(p => waitFor(p, () => document.querySelectorAll('.opts button').length === 6, null, 10000)))).every(Boolean));
  for (const p of phones) await p.locator('.opts button').first().click({ timeout: 8000 });
  ok('The movie poster, then the drinks card', await waitFor(tv, () => AE.state === 'drinks' && !!AE.card, null, 40000));
  { const r = await tv$(() => AE.card.rows.map(r => [r.take, r.give, !!r.win])); ok("The President's pick drinks (six pointed at ANNA); one MVP hands out 3", r.length === 7 && r[0][0] >= 1 && r.filter(x => x[1] === 3).length === 1 && r.every(x => x[0] <= 4), JSON.stringify(r)); }
  }
  // ================= THE NARC =================
  if (section('narc')) {
  await tally();
  await play('narc');
  ok('THE NARC starts: seven sheets, two narcs, a nosy neighbour, a drunk uncle, and guests nobody plays', await waitFor(tv, () => AE.state === 'game' && AE.game.def.id === 'narc' && AE.game.F.length === 7 && AE.game.F.filter(f => f.role === 'narc').length === 2 && AE.game.F.filter(f => f.role === 'nosy').length === 1 && AE.game.F.filter(f => f.role === 'uncle').length === 1 && AE.game.guests.length >= 4 && AE.game.phase === 'play', null, 20000));
  const ncRoles = await tv$(() => AE.game.F.map(f => f.role));
  { const seen = await Promise.all(phones.map((p, i) => waitFor(p, r => (r === 'narc' ? /NARC/ : r === 'uncle' ? /UNCLE/ : /TO DO/).test(document.getElementById('pmsg').textContent), ncRoles[i], 6000)));
    ok('Each phone says in private who you are (narc, drunk uncle, or a guest with chores) and your room', seen.every(Boolean), JSON.stringify(ncRoles)); }
  { const L = await Promise.all(phones.map(p => p.evaluate(() => [0, 1].map(i => document.querySelector(`.bigb[data-i="${i}"]`)?.textContent || ''))));
    ok('The buttons say what they do: a guest reads the next chore with an arrow (or HOLD on it), a narc BUST', L.every(([u], i) => ncRoles[i] === 'narc' ? /BUST/.test(u) : ncRoles[i] === 'uncle' ? /USE/.test(u) : /[←→↑↓↖↗↘↙]|HOLD/.test(u)), JSON.stringify(L)); }
  { await waitFor(tv, () => !AE.game.scene.children.some(o => o.isSprite && o.visible && Math.abs(o.position.y - 2.05) < 0.01), null, 8000); // (the ones each round starts with go first)
    const up = () => tv$(() => AE.game.scene.children.filter(o => o.isSprite && o.visible && Math.abs(o.position.y - 2.05) < 0.01).length), a = await up();
    await phones[2].locator('.opts.links button[data-id="where"]').click({ timeout: 8000 * SLOW });
    ok('WHERE AM I? shows the number over every sheet for a moment, then they go away', a === 0 && await waitFor(tv, () => { const G = AE.game; return G.scene.children.filter(o => o.isSprite && o.visible && Math.abs(o.position.y - 2.05) < 0.01).length === G.W.filter(w => w.o.alive).length; }, null, 4000) && await waitFor(tv, () => !AE.game.scene.children.some(o => o.isSprite && o.visible && Math.abs(o.position.y - 2.05) < 0.01), null, 8000), String(a)); }
  const NI = ncRoles.indexOf('narc'), NO = ncRoles.indexOf('nosy'), UI = ncRoles.indexOf('uncle'), GI = ncRoles.map((r, i) => r === 'guest' ? i : -1).filter(i => i >= 0);
  { // follow the arrow and nothing else: it has to lead a guest to the chore it names, round the walls
    const g = GI[3 % GI.length], DIR = { '→': [1, 0], '↗': [1, -1], '↑': [0, -1], '↖': [-1, -1], '←': [-1, 0], '↙': [-1, 1], '↓': [0, 1], '↘': [1, 1] };
    const r = await tv$(([g, DIR]) => { const G = AE.game; return G.follow(g, DIR); }, [g, DIR]);
    ok('Following the arrow on the phone leads from every room to the chore it names', r.every(x => x.ok), JSON.stringify(r.filter(x => !x.ok))); }
  { // hold USE and walk the guest from stop to stop until a whole chore is done (some chores have two stops)
    const g = GI[0], m0 = await tv$(() => AE.game.meter.done), b = phones[g].locator('.bigb[data-i="0"]');
    await b.dispatchEvent('pointerdown', { pointerId: 50, pointerType: 'touch', bubbles: true });
    let done = false; for (let t = 0; t < 40 && !done; t++) { await tv$(i => { const s = AE.game.spot(i); if (s) AE.game.place(i, s.x, s.z); }, g); await tv.waitForTimeout(400); done = await tv$(m => AE.game.meter.done > m || AE.game.phase !== 'play', m0); }
    ok('A guest holding the button at their chore fills the PARTY METER', done, JSON.stringify(await tv$(i => [AE.game.F[i].jobs, AE.game.F[i].step, AE.game.F[i].prog], g)));
    await b.dispatchEvent('pointerup', { pointerId: 50, pointerType: 'touch', bubbles: true }); }
  const V = GI[1];
  await tv$(([n, v]) => { const G = AE.game; for (const { o } of G.W) if (o.alive && Math.hypot(o.x - 8.6, o.z + 3.4) < 5) { o.x = 0; o.z = -3; } // (a sheet nobody plays that happens by would be the nearer one)
    G.F[n].cool = 0; G.place(n, 8.2, -3.4); G.place(v, 8.95, -3.4); }, [NI, V]);
  await tapB(phones[NI], 0, 51);
  ok('A narc tapping USE next to a sheet BUSTS it: the sheet comes off, there is the body', await waitFor(tv, v => !AE.game.F[v].alive && AE.game.bodies.length >= 1, V, 6000), JSON.stringify(await tv$(([n, v]) => [AE.game.F[n].cool, AE.game.F[v].alive, AE.game.bodies.length, AE.game.phase], [NI, V])));
  await tv.waitForTimeout(300); await tapB(phones[V], 1, 61); // (a haunt: pressing something is what makes a seat a player when the drinks are dealt)
  ok('The busted friend\'s phone turns into a spirit that still does chores and can HAUNT', await waitFor(phones[V], () => /spirit/.test(document.getElementById('scr').textContent) && /HAUNT/.test(document.querySelector('.bigb[data-i="1"]')?.textContent || ''), null, 6000));
  await tv$(n => { const d = AE.game.DOGS[0]; AE.game.place(n, d.x, d.z); AE.game.F[n].cool = 9; }, NI);
  await tapB(phones[NI], 1, 55);
  ok('A narc pressing ALARM at a dog door crawls out of the next one, and the house hears the flap', await waitFor(tv, n => { const f = AE.game.F[n], d = AE.game.DOGS[1]; return Math.hypot(f.x - d.x, f.z - d.z) < 1 && AE.game.heard.some(h => /dog door/.test(h.txt)); }, NI, 6000), JSON.stringify(await tv$(n => [AE.game.F[n].x, AE.game.F[n].z, AE.game.F[n].ventT], NI)));
  await tv$(n => AE.game.place(n, -7.5, 2.0), NI);
  await tapB(phones[NI], 1, 52);
  ok('A narc pressing ALARM in the GARAGE sabotages the garage: the fuse blows', await waitFor(tv, () => AE.game.sab && AE.game.sab.k === 'lights', null, 6000), JSON.stringify(await tv$(() => [AE.game.sab && AE.game.sab.k, AE.game.sabCool, AE.game.phase])));
  { const k = GI[2]; await tv$(i => AE.game.place(i, AE.game.FUSE.x, AE.game.FUSE.z), k); const b = phones[k].locator('.bigb[data-i="0"]');
    await b.dispatchEvent('pointerdown', { pointerId: 53, pointerType: 'touch', bubbles: true });
    ok('Holding USE at the fuse box turns the lights back on', await waitFor(tv, () => !AE.game.sab, null, 8000));
    await b.dispatchEvent('pointerup', { pointerId: 53, pointerType: 'touch', bubbles: true });
    await tv.screenshot({ path: 'tests/out/tv-narc.png' });
    ok('THE NARC draws in under 150 draw calls', (await draws()) < 150, await draws()); }
  await waitFor(tv, () => AE.game.sabCool <= 0, null, 6000);
  await tv$(n => AE.game.place(n, 2.0, 6.5), NI);
  await tapB(phones[NI], 1, 56);
  ok('...and in the KITCHEN it starts a grease fire', await waitFor(tv, () => AE.game.sab && AE.game.sab.k === 'fire', null, 6000), JSON.stringify(await tv$(() => [AE.game.sab && AE.game.sab.k, AE.game.sabCool])));
  { const [a, c] = [GI[0], GI[2]], ba = phones[a].locator('.bigb[data-i="0"]'), bc = phones[c].locator('.bigb[data-i="0"]');
    await tv$(([a, c]) => { AE.game.place(a, AE.game.EXT[0].x, AE.game.EXT[0].z); AE.game.place(c, AE.game.EXT[1].x, AE.game.EXT[1].z); }, [a, c]);
    await ba.dispatchEvent('pointerdown', { pointerId: 57, pointerType: 'touch', bubbles: true }); await tv.waitForTimeout(2200);
    ok('One extinguisher alone does not put the fire out', await tv$(() => !!(AE.game.sab && AE.game.sab.k === 'fire')));
    await bc.dispatchEvent('pointerdown', { pointerId: 58, pointerType: 'touch', bubbles: true });
    ok('Two phones holding USE at both extinguishers at once put it out', await waitFor(tv, () => !AE.game.sab, null, 8000), JSON.stringify(await tv$(() => AE.game.sab && [AE.game.sab.fix, AE.game.sab.t])));
    await ba.dispatchEvent('pointerup', { pointerId: 57, pointerType: 'touch', bubbles: true }); await bc.dispatchEvent('pointerup', { pointerId: 58, pointerType: 'touch', bubbles: true }); }
  await tv$(([o, n]) => { for (const g of AE.game.guests) if (Math.hypot(g.x - 8.3, g.z - 6.6) < 2) { g.x = -2; g.z = -6; } AE.game.place(o, 8.0, 6.6); AE.game.place(n, 8.6, 6.6); }, [NO, NI]);
  await tapB(phones[NO], 1, 59);
  ok('The nosy neighbour presses ALARM next to a narc: only their phone says BACON', await waitFor(phones[NO], () => /BACON/.test(document.getElementById('pmsg').textContent), null, 6000) && !/BACON/.test(await phones[NI].evaluate(() => document.getElementById('pmsg').textContent)));
  { const k = GI[2]; await tv$(i => { const b = AE.game.bodies[0]; AE.game.place(i, b.x - 0.9, b.z); }, k); await tapB(phones[k], 1, 54); }
  ok('REPORT next to the body calls a PARTY MEETING, and the phones turn into ballots', await waitFor(tv, () => AE.game.phase === 'meeting', null, 6000) && (await Promise.all(phones.map((p, i) => i === V ? true : waitFor(p, () => /WHO IS THE NARC/.test(document.getElementById('scr').textContent), null, 6000)))).every(Boolean));
  ok('The meeting shows what the house heard: the dog door, the sabotages and where they started', await waitFor(tv, () => { const t = document.querySelector('.nc-log')?.textContent || ''; return document.querySelectorAll('.nc-log li:not(.none)').length >= 4 && /dog door/.test(t) && /FIRE/.test(t) && /GARAGE/.test(t); }, null, 4000), await tv$(() => document.querySelector('.nc-log')?.textContent));
  ok('Each ballot carries its owner\'s own night (the nosy one remembers the BACON)', await waitFor(phones[NO], () => /BACON/.test(document.getElementById('scr').textContent) && /Your night/.test(document.getElementById('scr').textContent), null, 4000));
  ok('Everybody unmasks at the kitchen table (under 150 draw calls)', await waitFor(tv, () => AE.game.F.filter(f => f.alive).every(f => f.ch.root.visible)) && (await draws()) < 150, await draws());
  { const nu = await tv$(n => AE.game.F[n].seat.uid, NI);
    await tv$(i => { AE.game.F[i].seat.on = false; }, UI); // one phone is asleep: the vote does not wait for it
    await Promise.all(phones.map(async (p, i) => { if (i === V || i === UI) return; await tapOpt(p, i === NI ? 'skip' : 'v:' + nu).catch(() => { }); }));
    ok('Nobody waits for the vote of a phone that is asleep', await waitFor(tv, () => AE.game.phase === 'eject', null, 3000), JSON.stringify(await tv$(() => AE.game.phase)));
    await tv$(i => { AE.game.F[i].seat.on = true; }, UI);
    ok('The phones do not give the verdict away before the TV', !(await phones[NO].evaluate(() => /WAS/.test(document.getElementById('scr').textContent))) || await tv$(() => /WAS/.test(document.querySelector('.ae-banner')?.textContent || '')));
    ok('The votes count, and the narc goes in the pool', await waitFor(tv, n => AE.game.F[n].out === 'pool', NI, 12000), JSON.stringify(await tv$(() => AE.game.meeting && [...AE.game.meeting.votes.values()])));
    ok('...the dots drop in, then the TV says who goes in the pool (what they were waits for the splash)', await waitFor(tv, () => /goes in the pool/i.test(document.querySelector('.nc-foot')?.textContent || '') || AE.game.phase !== 'eject', null, 4000));
    ok('The pool film: the narc is thrown in, splash, the verdict', await waitFor(tv, () => /WAS A NARC/.test(document.querySelector('.ae-banner')?.textContent || '') || AE.game.phase !== 'eject', null, 8000)); }
  ok('Then everyone puts the sheets back on and the party goes on', await waitFor(tv, () => AE.game.phase === 'play', null, 12000));
  { const s = await smallText(); ok('Every word on the TV can be read from the couch (13 px at 720p)', !s.length, JSON.stringify(s)); }
  await tv$(() => AE.game.chores());
  ok('Every chore done: the guests win and the drinks card opens', await waitFor(tv, () => AE.state === 'drinks' && AE.card, null, 20000));
  { const r = await tv$(() => AE.card.rows.map(r => [r.take, r.give, !!r.win]));
    ok('Caught narcs drink 3; four guests win (the nosy one too); the dry uncle drinks 1; busted first is a sip', r.filter((_, i) => ncRoles[i] === 'narc').every(x => x[0] >= 3 && !x[2]) && r.filter(x => x[2]).length === 4 && r[UI][0] >= 1 && !r[UI][2] && r[V][0] >= 1, JSON.stringify(r)); }
  }
  // ================= STRUNG OUT =================
  if (section('strungout')) {
  await tally();
  await play('strungout');
  ok('STRUNG OUT starts: seven racers on the first roof, the race is on', await waitFor(tv, () => AE.state === 'game' && AE.game.def.id === 'strungout' && AE.game.Cs.length === 7 && AE.game.phase === 'race', null, 20000));
  ok('Every phone is one big button: STRING', (await Promise.all(phones.map(p => waitFor(p, () => document.querySelectorAll('.bigb').length === 1 && !document.querySelector('.stk') && /STRING/.test(document.querySelector('.bigb').textContent))))).every(Boolean));
  await phones[1].screenshot({ path: 'tests/out/phone-strungout.png' }).catch(() => { });
  { // hold STRING on the phone: the string sticks to the lights; let go: it lets go; let go while it glows: a gold one
    const b = phones[1].locator('.bigb[data-i="0"]'), press = on => b.dispatchEvent(on ? 'pointerdown' : 'pointerup', { pointerId: 51, pointerType: 'touch', bubbles: true });
    await tv$(() => { const G = AE.game, r = G.W.blds[0]; G.place(1, r.x1 - 20, r.top); }); await press(true);
    ok('Holding STRING sticks a string to the lights', await waitFor(tv, () => !!AE.game.Cs[1].att, null, 5000), JSON.stringify(await tv$(() => { const c = AE.game.Cs[1]; return [c.x, c.y, c.need, !!c.ground, c.down]; })));
    await press(false);
    ok('Letting go of STRING lets go of the string', await waitFor(tv, () => !AE.game.Cs[1].att, null, 5000));
    let gold = false; for (let k = 0; k < 8 && !gold; k++) { await tv$(() => { const G = AE.game, r = G.W.blds[0]; G.place(1, r.x1 - 20, r.top + 4); }); await press(true); // (a few tries: on a slow TV the glow is a frame or two long)
      await waitFor(tv, () => { const c = AE.game.Cs[1]; return c.att && c.th > 0.4; }, null, 3000); await press(false); await waitFor(tv, () => !AE.game.Cs[1].att, null, 3000); gold = await tv$(() => AE.game.Cs[1].golds > 0); }
    ok('Letting go while the string glows is a gold one', gold); }
  { const s0 = await tv$(() => { const G = AE.game, B = G.W.blds, i = B.findIndex((b, i) => i > 0 && b.x0 - B[i - 1].x1 > 12); G.place(3, (B[i - 1].x1 + B[i].x0) / 2, 0.6); return G.Cs[3].splats; });
    ok('Falling into the street is a splat', await waitFor(tv, s => AE.game.Cs[3].splats > s, s0, 5000));
    ok('...and the splatted racer goes on from a roof', await waitFor(tv, () => { const c = AE.game.Cs[3]; return c.down <= 0 && !!c.ground; }, null, 8000)); }
  { await tv$(() => { const G = AE.game, k = G.W.cans.find(k => !k.got); G.place(4, k.x, k.y - 1.3); });
    ok('Swinging through a beer grabs it (a point)', await waitFor(tv, () => AE.game.Cs[4].beers > 0, null, 5000)); }
  { await tv$(() => { const G = AE.game, k = G.W.bolts.find(k => !k.got); G.place(6, k.x, k.y - 1.3); });
    ok('Swinging through a BOLT can is turbo', await waitFor(tv, () => AE.game.Cs[6].bolt > 0 && AE.game.Cs[6].boltN === 1, null, 5000)); }
  // the police chopper: hang in its searchlight and it takes your string (held in the air right under it)
  // (stepped by hand: on a slow machine a racer falls out of the light between two pictures)
  { const r = await tv$(() => { const G = AE.game, c = G.Cs[5]; G.track(5); for (let k = 0; k < 400 && !c.busts && !G.done; k++) { G.place(5, G.chop.x + 0.8, G.chop.y - 4); G.update(1 / 60); } return [c.busts, c.lit, G.chop.x, G.chop.y, G.chop.ang, G.chop.g.visible]; });
    ok('Hanging in the police searchlight gets you BUSTED', r[0] > 0, JSON.stringify(r)); }
  await tv$(() => AE.game.track(-1));
  { // a seagull flying into somebody in the air knocks them off their string
    const g = await tv$(() => { const G = AE.game, c = G.Cs[2]; for (let k = 0; k < 400 && !(c.gulled > 0); k++) { G.place(2, G.cam.x, G.cam.y + 2); if (!G.gullL.length) G.gullAt(2); G.update(1 / 60); } return [c.gulled, G.gullL.length]; }).catch(e => [0, String(e)]);
    ok('A seagull flying into you knocks you off your string', g[0] > 0, JSON.stringify(g)); }
  await tv.screenshot({ path: 'tests/out/tv-strungout.png' });
  ok('STRUNG OUT draws in under 200 draw calls', (await draws()) < 200, await draws());
  await tv$(() => { const G = AE.game; G.place(0, G.W.END - 1.5, G.W.bar.top + 1.5); G.Cs[0].vx = 6; });
  ok('Reaching the bar first calls LAST CALL, with fireworks over the bar', await waitFor(tv, () => AE.game.Cs[0].place === 1 && AE.game.callT > 0 && AE.game.fireLive > 0, null, 6000));
  ok('LAST CALL runs out and the leg card shows everyone, with who drinks', await waitFor(tv, () => { const c = document.querySelector('.hud-strungout .so-card.on'); return !!c && c.querySelectorAll('div').length === 7 && /DRINK 1/.test(c.textContent); }, null, 40000));
  const soTake = await tv$(() => AE.game.Cs.map(c => Math.min(4, Math.min(3, c.splats + c.busts) + c.lasts)));
  ok('...then the drinks card opens', await waitFor(tv, () => AE.state === 'drinks' && !!AE.card, null, 20000));
  { const r = await tv$(() => AE.card.rows.map(r => [r.take, r.give, !!r.win])); ok('First in hands out 3; whoever missed last call drinks, and a splat or a bust is one more', r[0][1] >= 3 && r[0][2] && r.every((x, i) => x[0] === soTake[i]) && r[3][0] >= 1 && r[5][0] >= 1 && r.filter(x => x[0] >= 1).length >= 4, JSON.stringify([r, soTake])); }
  }
  // ================= RUSSIAN =================
  if (section('russian')) {
  await tally();
  await play('russian');
  ok('RUSSIAN starts: seven chairs round the table, one revolver, somebody has the gun', await waitFor(tv, () => AE.state === 'game' && AE.game.def.id === 'russian' && AE.game.Cs.length === 7 && AE.game.phase === 'choose' && !!AE.game.turn, null, 20000));
  { const RS = await tv$(() => AE.game.turn.s.i), RB = (RS + 1) % 7, RB2 = (RS + 2) % 7;
    ok("The shooter's phone offers PULL, SPIN and AIM", await waitFor(phones[RS], () => ['pull', 'spin', 'aim'].every(id => document.querySelector(`.opts button[data-id="${id}"]`))));
    await phones[RS].screenshot({ path: 'tests/out/phone-russian-turn.png' }).catch(() => { }); await phones[RB].screenshot({ path: 'tests/out/phone-russian-bet.png' }).catch(() => { });
    ok('Everyone else gets BANG or CLICK to bet on', (await Promise.all(phones.map((p, i) => i === RS ? true : waitFor(p, () => !!document.querySelector('.opts button[data-id="bang"]') && !!document.querySelector('.opts button[data-id="click"]'))))).every(Boolean));
    { const v0 = await phones[RB].evaluate(() => document.getElementById('scr').textContent);
      await tapOpt(phones[RB], 'heckle');
      ok("HECKLE yells over the player's card on the TV, places no bet and leaves their screen alone", await waitFor(tv, i => { const c = document.querySelectorAll('.hud-russian .ru-board .c')[i]; return c.classList.contains('yell') && c.querySelector('.yl').textContent.length > 3; }, RB, 6000) && await tv$(i => !AE.game.Cs[i].bet, RB) && await phones[RB].evaluate(v => document.getElementById('scr').textContent === v, v0)); }
    await tapOpt(phones[RB], 'click'); await tapOpt(phones[RB2], 'bang');
    ok('A bet tapped on a phone shows on the TV', await waitFor(tv, ([a, b]) => AE.game.Cs[a].bet === 'click' && AE.game.Cs[b].bet === 'bang', [RB, RB2], 6000));
    const p0 = await tv$(i => AE.game.Cs[i].pts, RS); await tv$(() => AE.game.rig(false));
    await tapOpt(phones[RS], 'pull');
    ok("After PULL the shooter's phone is one big SQUEEZE button, and nothing fires until it is pressed", await waitFor(phones[RS], () => /SQUEEZE/.test(document.querySelector('.bigb')?.textContent || ''), null, 8000) && await tv.waitForTimeout(1500).then(() => tv$(() => AE.game.phase === 'tension')));
    await tapB(phones[RS], 0, 60);
    ok('PULL on an empty chamber: click, the shooter scores, a CLICK bet pays 1, a BANG bet pays nothing', await waitFor(tv, ([s, a, b, p]) => AE.game.phase === 'reveal' && AE.game.Cs[s].pts > p && !AE.game.Cs[s].out && AE.game.Cs[a].last && AE.game.Cs[a].last.gain === 1 && AE.game.Cs[b].last && !AE.game.Cs[b].last.right, [RS, RB, RB2, p0], 15000), JSON.stringify(await tv$(() => [AE.game.phase, AE.game.Cs.map(c => [c.pts, c.bet, c.last])])));
    ok('...and the gun slides to the next chair', await waitFor(tv, a => AE.game.turn && AE.game.turn.s.i === a && AE.game.phase === 'choose', RB, 15000));
    await waitFor(phones[RB2], () => !!document.querySelector('.opts button[data-id="bang"]'), null, 6000); await tapOpt(phones[RB2], 'bang');
    await waitFor(phones[RB], () => !!document.querySelector('.opts button[data-id="spin"]'), null, 6000); await tv$(() => { AE.game.rig(true); AE.game.gun.ch.fill(true); }); // (every chamber full, to see below that Boris empties the drum before he loads it)
    await tv$(i => { // what the TV shows from the trigger on, a frame at a time: the flag first, then the fall, and what the odds box says
      const G = AE.game, c = G.Cs[i], up = G.update, f = window.__ruFall = { flagFirst: false, words: new Set() };
      G.update = (dt, d) => { up(dt, d); if (c.out && c.fall < 0 && G.gunFlag.visible) f.flagFirst = true; if (c.out && G.phase === 'reveal') f.words.add(document.querySelector('.hud-russian .ru-odds b').textContent); };
    }, RB);
    await tapOpt(phones[RB], 'spin');
    ok('SPIN spins the drum (and costs a sip)', await waitFor(tv, a => AE.game.Cs[a].spins === 1, RB, 6000));
    await waitFor(phones[RB], () => /SQUEEZE/.test(document.querySelector('.bigb')?.textContent || ''), null, 8000); await tapB(phones[RB], 0, 61);
    ok('A loaded chamber: BANG, out of the chair, and the BANG bet pays 3', await waitFor(tv, ([a, b]) => AE.game.Cs[a].out && AE.game.Cs[b].last && AE.game.Cs[b].last.gain === 3, [RB, RB2], 15000), JSON.stringify(await tv$(() => AE.game.Cs.map(c => [c.out, c.bet, c.last]))));
    ok('The BANG flag springs out before the chair goes, and the odds box says FIRED, never CERTAIN', await waitFor(tv, i => AE.game.Cs[i].fall > 0.2, RB, 8000) && await tv$(() => __ruFall.flagFirst && [...__ruFall.words].join() === 'FIRED'), await tv$(() => JSON.stringify([__ruFall.flagFirst, [...__ruFall.words]])));
    await tv.screenshot({ path: 'tests/out/tv-russian-bang.png' });
    ok('The one on the floor still bets from their phone', await waitFor(phones[RB], () => /out, but you still bet/i.test(document.getElementById('scr').textContent), null, 15000));
    ok('The gun skips the empty chair', await waitFor(tv, b => AE.game.turn && AE.game.turn.s.i === b && AE.game.phase === 'choose', RB2, 15000));
    // (he loaded it on top of what was left: the line that empties the drum stood behind a remark, so the TV said 2 BANGS over a drum with 3 or 4 by the end of a game)
    ok('Boris empties the drum before he loads it again: it holds as many bangs as the TV says', await tv$(() => AE.game.gun.ch.filter(Boolean).length === AE.game.gun.B), JSON.stringify(await tv$(() => [AE.game.gun.ch, AE.game.gun.B])));
    await waitFor(phones[RB2], () => !!document.querySelector('.opts button[data-id="aim"]'), null, 6000); await tv$(() => AE.game.rig(false));
    await tapOpt(phones[RB2], 'aim');
    ok('AIM AT A FRIEND lists only who is still sitting', await waitFor(phones[RB2], s => !!document.querySelector(`.opts button[data-id="t:${s}"]`) && document.querySelectorAll('.opts button').length === 6, RS, 6000));
    await tapOpt(phones[RB2], 't:' + RS);
    await waitFor(phones[RB2], () => /SQUEEZE/.test(document.querySelector('.bigb')?.textContent || ''), null, 8000); await tapB(phones[RB2], 0, 62);
    ok('Aimed, and it clicked: the gun turns round and the shooter pulls again', await waitFor(tv, b => AE.game.turn && AE.game.turn.s.i === b && AE.game.turn.forced, RB2, 15000));
    await tv.waitForTimeout(400); await tv.screenshot({ path: 'tests/out/tv-russian.png' });
    { // a phone that is asleep: the table doesn't wait its 40 seconds out (the clock moved by hand)
      const t = await tv$(async () => { const G = AE.game, s = () => G.turn.s.seat; let k = 0; for (; k < 900 && !(G.phase === 'choose' && !G.turn.choice); k++) { G.rig(false); G.update(1 / 30); if (G.phase === 'tension') G.turn.armed = true; } const c = G.turn.s, on = c.seat.on; c.seat.on = false; let t = 0; for (; t < 60 && !(G.phase === 'reveal' && G.turn.s === c); t += 1 / 30) { G.rig(false); G.update(1 / 30); } c.seat.on = on; return t; });
      ok('A shooter whose phone is asleep holds the table up for under five seconds', t > 0.5 && t < 5, t.toFixed(1)); }
    await tv$(() => AE.game.say('THE GUN IS NOT LOADED. PROBABLY.')); await tv.waitForTimeout(900); // (his bubble is checked while he talks: GitHub once caught it up, a run here never had)
    { const sm = await smallText(); ok("RUSSIAN's words on the TV read from the couch: none under 13 px", !sm.length, JSON.stringify(sm)); }
    ok('RUSSIAN draws in under 150 draw calls', (await draws()) < 150, await draws());
    await tv$(() => { const r = window.__ruGeo = []; const seen = new Set(); AE.game.scene.traverse(o => { const g = o.isMesh && o.geometry; if (!g || seen.has(g)) return; seen.add(g); const x = { name: g.type + '<' + (o.parent ? o.parent.type : '') + (o.userData.baked ? '*' : ''), freed: false }; r.push(x); g.addEventListener('dispose', () => { x.freed = true; }); }); });
    await tv$(i => AE.game.knockAllBut(i), RS);
    ok('Last one sitting: the drinks card opens', await waitFor(tv, () => AE.state === 'drinks' && !!AE.card, null, 30000));
    ok('...and everything the room was built from is freed with the game (the lamp shade stayed on the graphics card)', await tv$(() => window.__ruGeo.length > 20 && window.__ruGeo.every(x => x.freed)), await tv$(() => JSON.stringify({ n: window.__ruGeo.length, left: window.__ruGeo.filter(x => !x.freed).map(x => x.name).slice(0, 8) })));
    { const r = await tv$(() => AE.card.rows.map(r => [r.take, r.give, !!r.win]));
      ok('The last one sitting hands out 3; first out drinks 3 plus a sip for the spin; the rest drink 2', r[RS][2] && r[RS][1] >= 3 && r[RS][0] === 0 && r[RB][0] === 4 && r.filter(x => x[2]).length === 1 && r.every((x, i) => i === RS || i === RB || x[0] === 2), JSON.stringify(r)); } }
  }
  // ================= GORILLA WARFARE =================
  if (section('gorilla')) {
  await tally();
  await play('gorilla');
  ok('GORILLA WARFARE starts: one of the seven is the gorilla, the town is standing', await waitFor(tv, () => AE.state === 'game' && AE.game.def.id === 'gorilla' && AE.game.Cs.length === 7 && AE.game.phase === 'play' && AE.game.apeIndex >= 0 && AE.game.B.length > 28 && AE.game.B.every(b => b.st === 0), null, 20000));
  { const AP = await tv$(() => AE.game.apeIndex), LI = [0, 1, 2, 3, 4, 5, 6].filter(i => i !== AP), apeP = phones[AP];
    ok('The gorilla\'s phone gets SMASH and GRAB; everyone else gets DIVE and ROCKET', await waitFor(apeP, () => /SMASH/.test(document.querySelector('.bigb[data-i="0"]')?.textContent || '') && /GRAB/.test(document.querySelector('.bigb[data-i="1"]')?.textContent || '')) && (await Promise.all(LI.map(i => waitFor(phones[i], () => /DIVE/.test(document.querySelector('.bigb[data-i="0"]')?.textContent || '') && /ROCKET/.test(document.querySelector('.bigb[data-i="1"]')?.textContent || ''))))).every(Boolean));
    // park everyone far away on the edge so they stay out of the way
    await tv$(li => li.forEach((i, k) => AE.game.place(i, -31.5, -13 + k * 1.2)), LI);
    { await tv$(i => AE.game.place(i, 4.5, 4.5, 0), AP); const x0 = await tv$(() => AE.game.ape.x), za = await apeP.locator('#zl').boundingBox(), ax = za.x + za.width / 2, ay = za.y + za.height / 2;
      await apeP.mouse.move(ax, ay); await apeP.mouse.down(); await apeP.mouse.move(ax + 60, ay, { steps: 4 });
      ok('The stick stomps the gorilla along the street', await waitFor(tv, a => AE.game.ape.x > a + 1, x0, 8000)); await apeP.mouse.up(); }
    { const bi = await tv$(i => { const G = AE.game, b = G.B.find(b => { const bx = [-27, -18, -9, 0, 9, 18, 27].reduce((a, x) => Math.abs(x - b.x) < Math.abs(a - b.x) ? x : a); return bx > -27 && Math.abs((b.x - b.w / 2) - (bx - 2.5)) < 0.1 && b.st === 0; }); b.hp = 1; G.place(i, b.x - b.w / 2 - 2.2, b.z, Math.PI / 2); return b.i; }, AP);
      await tv.waitForTimeout(300); await holdB(apeP, 0, 70);
      ok('SMASH next to a building brings it down and runs up the damage bill', await waitFor(tv, i => AE.game.B[i].st >= 1 && AE.game.bill > 0, bi, 6000), JSON.stringify(await tv$(i => [AE.game.B[i].st, AE.game.B[i].hp, AE.game.bill, AE.game.ape.x, AE.game.ape.act], bi)));
      ok('...and it falls into rubble', await waitFor(tv, i => AE.game.B[i].st === 2, bi, 6000)); }
    { const V = LI[0]; await tv.waitForTimeout(800); await tv$(([a, v]) => { AE.game.place(a, 4.5, 4.5, 0); AE.game.place(v, 4.5, 7.8); }, [AP, V]); await tv.waitForTimeout(200); await holdB(apeP, 0, 71);
      ok('A little guy under the fists is flattened', await waitFor(tv, v => AE.game.Cs[v].flats === 1, V, 6000), JSON.stringify(await tv$(v => [AE.game.Cs[v].st, AE.game.Cs[v].x, AE.game.Cs[v].z, AE.game.ape.act], V)));
      ok('...and their phone says FLATTENED', await waitFor(phones[V], () => /FLATTENED/.test(document.getElementById('scr').textContent), null, 6000)); }
    { const V = LI[1]; await tv.waitForTimeout(800);
      for (let k = 0; k < 3 && (await tv$(v => AE.game.Cs[v].st, V)) !== 'held'; k++) { // (again if a press is lost: GitHub's TV pauses for want of a picture)
        await tv$(([a, v]) => { AE.game.place(a, -4.5, 4.5, 0); AE.game.place(v, -4.5, 7.3); }, [AP, V]); await tv.waitForTimeout(200); await holdB(apeP, 1, 72 + k * 100); await waitFor(tv, v => AE.game.Cs[v].st === 'held', V, 2500); }
      ok('GRAB picks up the little guy in front', await waitFor(tv, v => AE.game.Cs[v].st === 'held', V, 6000), JSON.stringify(await tv$(v => [AE.game.Cs[v].st, AE.game.ape.act, AE.game.ape.cool], V)));
      ok('...their phone says WRIGGLE and the gorilla\'s says THROW', await waitFor(phones[V], () => /WRIGGLE/.test(document.querySelector('.bigb')?.textContent || ''), null, 6000) && await waitFor(apeP, () => /THROW/.test(document.querySelector('.bigb[data-i="1"]')?.textContent || ''), null, 6000));
      await tv.waitForTimeout(700); await holdB(apeP, 1, 73);
      ok('THROW sends them across town, flat', await waitFor(tv, v => AE.game.Cs[v].flats === 1 && AE.game.Cs[v].st === 'flat', V, 6000), JSON.stringify(await tv$(v => [AE.game.Cs[v].st, AE.game.Cs[v].flats], V))); }
    { // the gorilla's street is barely wider than the gorilla: walking into the end of a block takes it round the corner, not to a stop
      const at = await tv$(i => { const G = AE.game, clear = (x, z) => !G.B.some(b => b.st < 2 && Math.abs(x - b.x) < b.w / 2 + 1.5 && Math.abs(z - b.z) < b.d / 2 + 1.5); const b = G.B.find(b => b.st === 0 && b.w >= 5 && b.x > -20 && b.x < 20 && b.z - b.d / 2 > -13 && clear(b.x - b.w / 2 - 1.6, b.z - b.d / 2 - 1) && [0, 1, 2, 3].every(k => clear(b.x - b.w / 2 - 1.6 + k * 2, b.z - b.d / 2 - 1.6))); if (!b) return null; G.place(i, b.x - b.w / 2 - 1.55, b.z - b.d / 2 - 0.4, 0); return { x: G.ape.x, z: G.ape.z }; }, AP);
      const za = await apeP.locator('#zl').boundingBox(), ax = za.x + za.width / 2, ay = za.y + za.height / 2; await apeP.mouse.move(ax, ay); await apeP.mouse.down(); await apeP.mouse.move(ax + 60, ay, { steps: 4 });
      ok('Pushed against the end of a block, the gorilla walks round the corner', !!at && await waitFor(tv, a => AE.game.ape.x > a.x + 2.5 && AE.game.ape.z < a.z - 0.4, at, 8000), JSON.stringify([at, await tv$(() => [AE.game.ape.x, AE.game.ape.z])])); await apeP.mouse.up(); }
    { const R = LI.slice(2, 5); await tv$(([a, r]) => { const G = AE.game; G.crates.forEach(k => { k.on = false; }); G.place(a, 4.5, -4.5, 0); G.ape.safe = 0; G.ape.hits = []; r.forEach((i, k) => { G.place(i, 13.5, -10 + k * 2.5); }); }, [AP, R]);
      for (const i of R) await tv$(i => { const c = AE.game.Cs[i]; AE.game.crate(c.x, c.z); }, i);
      ok('Running over a red crate gives a little guy a rocket', await waitFor(tv, r => r.every(i => AE.game.Cs[i].rocket), R, 6000));
      ok('...and the phone says so', await waitFor(phones[R[0]], () => /fire at the gorilla/i.test(document.getElementById('scr').textContent), null, 6000));
      const need = await tv$(() => AE.game.need);
      for (const [k, i] of R.slice(0, need).entries()) await holdB(phones[i], 1, 74 + k);
      ok('Enough rockets in quick succession and the gorilla is DAZED', await waitFor(tv, () => AE.game.ape.daze > 0, null, 8000), JSON.stringify(await tv$(r => [r.map(i => [AE.game.Cs[i].rocket, AE.game.Cs[i].landed]), AE.game.ape.hits.length, AE.game.rockets.length], R))); }
    ok('A rocket that landed a while ago stops counting, and its light goes out', await tv$(async () => { const G = AE.game, u = G.update; G.ape.daze = 0; G.ape.hits.length = 0; const lit = () => document.querySelectorAll('.hud-gorilla .gw-rk i.on').length; G.ape.safe = -1; G.rockets.push({ m: new G.ape.root.constructor(), x: G.ape.x, y: 4, z: G.ape.z, by: G.Cs.find(c => !c.ape), t: 0, tr: 9 }); u(0.02); const on = lit(); for (let k = 0; k < 170; k++) u(0.05); return on === 1 && lit() === 0; }));
    await tv.screenshot({ path: 'tests/out/tv-gorilla.png' });
    ok('GORILLA WARFARE draws in under 200 draw calls', (await draws()) < 200, await draws());
    await tv$(() => { const t = AE.game.ape.tag, r = window.__apeTag = { map: false, mat: false }; t.material.map.addEventListener('dispose', () => { r.map = true; }); t.material.addEventListener('dispose', () => { r.mat = true; }); });
    await tv$(() => AE.game.skip());
    ok('Round two: somebody else is the gorilla', await waitFor(tv, a => AE.game.round === 2 && AE.game.phase === 'play' && AE.game.apeIndex !== a, AP, 20000));
    ok('The last gorilla\'s name tag is freed when the next one\'s goes up (one was left on the graphics card every round)', await tv$(() => window.__apeTag.map && window.__apeTag.mat), await tv$(() => JSON.stringify(window.__apeTag)));
    // nobody touches the second gorilla: it wrecks the town by itself, and none of that wins its player anything
    const A2 = await tv$(() => { AE.game.idle = 0.5; return AE.game.apeIndex; });
    ok('A gorilla nobody is driving goes on a rampage by itself', await waitFor(tv, () => AE.game.ape.auto && AE.game.bill > 0, null, 30000), await tv$(() => JSON.stringify([AE.game.ape.auto, AE.game.bill])));
    await tv$(() => AE.game.skip());
    ok('...and its bill is not counted for the player', await waitFor(tv, a => AE.game.phase === 'over' && AE.game.bill > 0 && AE.game.Cs[a].bill === 0, A2, 8000));
    ok('After the last gorilla the drinks card opens', await waitFor(tv, () => AE.state === 'drinks' && !!AE.card, null, 20000));
    { const r = await tv$(() => AE.card.rows.map(r => [r.take, r.give, !!r.win])); ok('The biggest damage bill hands out 3; flattened little guys drink', r[AP][1] >= 3 && r[AP][2] && r[LI[0]][0] >= 1 && r[LI[1]][0] >= 1, JSON.stringify(r)); } }
  }
  // ================= BATTLE =================
  if (section('battle')) {
  await tally();
  await play('battle');
  ok('BATTLE starts: two teams of four fleets (seven admirals and one computer), every fleet a different kind', await waitFor(tv, () => { const G = AE.game; return AE.state === 'game' && G.def.id === 'battle' && G.phase === 'fight' && G.F.length === 8 && G.F.filter(f => f.seat).length === 7 && [0, 1].every(t => new Set(G.F.filter(f => f.team === t).map(f => f.role)).size === 4); }, null, 20000));
  { const fi = await tv$(() => AE.seats.list.map(s => AE.game.F.findIndex(f => f.seat === s)));
    ok('Every phone gets a stick, its fleet\'s SPECIAL and BOOST', (await Promise.all(phones.map((p, i) => tv$(i => AE.game.F[i].RL.special, fi[i]).then(sp => waitFor(p, sp => /BOOST/.test(document.getElementById('scr').textContent) && document.getElementById('scr').textContent.includes(sp) && !!document.getElementById('zl'), sp))))).every(Boolean));
    const k = 1, f = fi[k];
    await tv$(i => AE.game.place(i, -10, 14, 0), f);
    { const x0 = await tv$(i => AE.game.F[i].ax, f), za = await phones[k].locator('#zl').boundingBox(), ax = za.x + za.width / 2, ay = za.y + za.height / 2;
      await phones[k].mouse.move(ax, ay); await phones[k].mouse.down(); await phones[k].mouse.move(ax + 60, ay, { steps: 4 });
      ok('The stick flies that fleet', await waitFor(tv, ([i, a]) => AE.game.F[i].ax > a + 2 || AE.game.F[i].dead > 0, [f, x0], 10000));
      // the ships keep up with the stick: at full speed the flagship trails its place in the formation by under a quarter second
      await tv.waitForTimeout(700);
      const lag = await tv$(i => { const f = AE.game.F[i], s = f.ships.find(s => s.alive), c = Math.cos(f.head), si = Math.sin(f.head); return Math.hypot(f.ax + s.ox * c - s.oz * si - s.x, f.az + s.ox * si + s.oz * c - s.z) / f.RL.sp; }, f);
      ok('A fleet answers the stick: at full speed its flagship is under a quarter second behind where the stick puts it', lag < 0.25, lag); await phones[k].mouse.up(); }
    { const g = fi[2]; await tv$(i => { AE.game.F[i].cd = 0; }, g); await tapB(phones[2], 0, 61);
      if (!await waitFor(tv, i => AE.game.F[i].cd > 0, g, 3000)) { await tv$(i => { AE.game.F[i].cd = 0; }, g); await holdB(phones[2], 0, 62); }
      ok('SPECIAL on the phone fires the fleet\'s special', await waitFor(tv, i => AE.game.F[i].cd > 0, g, 6000), await tv$(i => AE.game.F[i].role, g)); }
    { const g = fi[3]; await tv$(i => { AE.game.F[i].bcd = 0; }, g); await tapB(phones[3], 1, 63);
      if (!await waitFor(tv, i => AE.game.F[i].boost > 0 || AE.game.F[i].bcd > 0, g, 3000)) { await tv$(i => { AE.game.F[i].bcd = 0; }, g); await holdB(phones[3], 1, 64); }
      ok('BOOST on the phone burns the engines', await waitFor(tv, i => AE.game.F[i].bcd > 0, g, 6000)); }
    { const d = await tv$(() => { const G = AE.game, f = G.F.find(f => f.role === 'dread' && f.dead <= 0 && f.seat); const i = f.i; G.place(i, -20, -8, 0); const foe = G.F.find(g => g.team !== f.team && g.role === 'wolves'); G.place(foe.i, 5, -8, 0); f.cd = 0; G.special(i); return [i, foe.i, G.hp(foe.i)]; });
      ok('The dreadnought\'s MEGA BEAM charges, then cuts through the ships in front of it', await waitFor(tv, ([i, j, h]) => AE.game.F[i].beams > 0 && (AE.game.hp(j) < h || AE.game.F[j].dead > 0), d, 8000), JSON.stringify(d)); }
    { const h0 = await tv$(() => { const G = AE.game; G.setKeg(-100); return G.ST[1].hp; });
      ok('A full keg fires the KEG CANNON down the middle into the other station', await waitFor(tv, h => AE.game.ST[1].hp <= h - 600 && AE.game.keg.lock > 0, h0, 8000), JSON.stringify(await tv$(() => [AE.game.ST[1].hp, AE.game.keg.m, AE.game.keg.lock]))); }
    // the side with more ships by the keg pours: one stray ship of the other side only slows it (it used to stop it for everybody)
    { const d = await tv$(() => { const G = AE.game; G.keg.lock = 0; G.keg.fire = null; G.setKeg(0);
        for (const f of G.F) { for (const s of f.ships) { s.alive = true; s.hp = s.max; } f.dead = 0; for (const g of f.fighters) g.alive = false; f.fz = -99; f.ax = G.ST[f.team].x + G.ST[f.team].dir * 13; }
        const by = (t, r) => G.F.find(f => f.team === t && f.role === r), a = by(0, 'dread'), c = by(0, 'carrier'), b = by(1, 'carrier'); G.place(a.i, -8, -3, 0); G.place(c.i, -7, 5, 0); G.place(b.i, 8, 0, Math.PI);
        for (const f of G.F) if (![a, b, c].includes(f)) G.place(f.i, G.ST[f.team].x + G.ST[f.team].dir * 13, f.slotZ, f.head); let m = 0; for (let k = 0; k < 12; k++) { G.update(1 / 30); m = Math.min(m, G.keg.m); } return [m, G.keg.to]; });
      ok('More ships by the keg than the other side: it pours for them, contested or not', d[0] < -0.5, JSON.stringify(d)); }
    // a dreadnought parked at home cannot reach the other station, and an asteroid stops the beam
    { const d = await tv$(() => { const G = AE.game, o = G.ROCKS[0]; return { home: [0, 1].map(t => { const x0 = G.ST[t].x + G.ST[t].dir * 17.5; return Math.abs(G.ST[1 - t].x - x0) - 7 - G.beamEnd(x0, 0, G.ST[t].dir, 0); }), rock: G.beamEnd(o.x - 12, o.z, 1, 0), far: 12 }; });
      ok('A MEGA BEAM from the starting place falls short of the other station, and an asteroid stops it', d.home.every(x => x > 1) && d.rock < d.far, JSON.stringify(d)); }
    // what is left of a wolf pack closes up and keeps the pack's speed (it crawled at a quarter of it)
    { const v = await tv$(() => { const G = AE.game, f = G.F.find(f => f.role === 'wolves'); for (const s of f.ships) { s.alive = true; s.hp = s.max; } f.dead = 0; G.sink(f.i, 3); const c = f.ships.find(s => s.alive); return [c.ox, c.oz, f.RL.ships[0][1], f.RL.ships[0][2]]; });
      ok('The last ship of a pack takes the lead place in the formation', v[0] === v[2] && v[1] === v[3], JSON.stringify(v)); }
    { const w = fi[4]; await tv$(i => AE.game.wipe(i), w);
      ok('A sunk fleet: the phone says SPACE DUST', await waitFor(phones[4], () => /SPACE DUST/.test(document.getElementById('scr').textContent) && !!document.getElementById('zl'), null, 6000));
      await tv$(i => { const f = AE.game.F[i]; f.dead = f.build = 12; f.mash = 0; }, w); await tapB(phones[4], 0, 65); if (!await waitFor(tv, i => AE.game.F[i].mash > 0, w, 3000)) await holdB(phones[4], 0, 66);
      ok('...a tap on BUILD FASTER brings the new fleet closer', await waitFor(tv, i => AE.game.F[i].mash > 0, w, 6000)); await tv$(i => { AE.game.F[i].dead = Math.min(AE.game.F[i].dead, 3); }, w);
      ok('...and the station builds a new fleet a few seconds later', await waitFor(tv, i => AE.game.F[i].dead <= 0 && AE.game.F[i].ships.every(s => s.alive), w, 12000) && await waitFor(phones[4], () => /BOOST/.test(document.getElementById('scr').textContent), null, 8000)); }
    { const px = await tagPx(); ok("Every admiral's name tag reads from the couch: letters 14 px or more on a 720-line TV", px >= 13.9, px); }
    // a tag a game keeps the same size on the screen (no size attenuation: its scale is a share of the screen, not metres) is
    // that game's business: the readable-tag rule measured it as if in metres and blew CHASE CAM's names up to 170 px
    { const y = await tv$(async () => { let t0 = null; AE.game.scene.traverse(o => { if (!t0 && o.isSprite && o.userData.aeTag) t0 = o; });
        const s = t0.clone(); s.material = t0.material.clone(); s.material.sizeAttenuation = false; s.scale.set(0.2, 0.05, 1); s.position.set(0, 2, 0); AE.game.scene.add(s);
        await new Promise(r => setTimeout(r, 1500)); const y = s.scale.y; AE.game.scene.remove(s); s.material.dispose(); return y; });
      ok('A name tag a game keeps the same size on the screen is left at that size by the readable-tag rule', Math.abs(y - 0.05) < 1e-6, y); }
    { const sm = await smallText(); ok("BATTLE's words on the TV read from the couch: none under 13 px", !sm.length, JSON.stringify(sm)); }
    // a see-through material drawn from both sides that writes no depth is drawn once (three draws it twice otherwise, marks it
    // changed both times and works its shader out again on every draw)
    { const n = await tv$(() => { let n = 0; AE.game.scene.traverse(o => { const m = o.material; for (const x of Array.isArray(m) ? m : m ? [m] : []) if (x.transparent && x.side === 2 && !x.depthWrite && !x.forceSinglePass) n++; }); return n; });
      ok('No see-through two-sided material in BATTLE is drawn twice a frame', n === 0, n); }
    await tv.waitForTimeout(800); await tv.screenshot({ path: 'tests/out/tv-battle.png' });
    ok('BATTLE draws in under 150 draw calls', (await draws()) < 150, await draws());
    const lose = await tv$(() => { AE.game.kill(1); return AE.game.F.filter(f => f.team === 1 && f.seat).map(f => f.seat.uid); });
    ok('Blowing up a station ends the battle and the drinks card opens', await waitFor(tv, () => AE.state === 'drinks' && !!AE.card, null, 20000));
    { const r = await tv$(l => AE.card.rows.map(r => [r.take, r.give, !!r.win, l.includes(r.id)]), lose); ok('The winners hand out sips; the losing team drinks 2 each and gets no win', r.every(x => x[3] ? x[0] >= 2 && !x[2] : x[2] && x[1] >= 1), JSON.stringify(r)); } }
  }
  // ================= PROP HUNT =================
  if (section('prophunt')) {
  await tally();
  await play('prophunt');
  ok('PROP HUNT starts: one hunter, six things on the wall, the hide is on', await waitFor(tv, () => AE.state === 'game' && AE.game.def.id === 'prophunt' && AE.game.phase === 'hide' && AE.game.hiders.length === 6, null, 20000));
  { const H1 = await tv$(() => AE.game.E.indexOf(AE.game.hunter)), HI = [0, 1, 2, 3, 4, 5, 6].filter(i => i !== H1);
    ok("The hunter's phone says TURN AROUND; everyone else gets SWAP and LOCK IN", await waitFor(phones[H1], () => /TURN AROUND/.test(document.getElementById('scr').textContent)) && (await Promise.all(HI.map(i => waitFor(phones[i], () => /SWAP/.test(document.querySelector('.bigb[data-i="0"]')?.textContent || '') && /LOCK IN/.test(document.querySelector('.bigb[data-i="1"]')?.textContent || ''))))).every(Boolean));
    const a = HI[0], k0 = await tv$(i => AE.game.E[i].k, a);
    await tapB(phones[a], 0, 60);
    ok('SWAP turns your thing into something else', await waitFor(tv, ([i, k]) => AE.game.E[i].k !== k, [a, k0], 6000));
    { const x0 = await tv$(i => AE.game.E[i].x, a), za = await phones[a].locator('#zl').boundingBox(), ax = za.x + za.width / 2, ay = za.y + za.height / 2;
      await phones[a].mouse.move(ax, ay); await phones[a].mouse.down(); await phones[a].mouse.move(ax + 60, ay, { steps: 4 });
      ok('The stick slides your thing along the wall', await waitFor(tv, ([i, x]) => AE.game.E[i].x > x + 0.5, [a, x0], 8000)); await phones[a].mouse.up(); }
    await tv.waitForTimeout(300); await tv.screenshot({ path: 'tests/out/tv-prophunt-hide.png' });
    for (const i of HI) await tapB(phones[i], 1, 61 + i);
    // (a tap can be lost when the machine is busy: tap again, a bounded few times, for anyone not locked in yet; LOCK IN is a
    // switch, so never for someone who is)
    for (let k = 0; k < 3 && !(await waitFor(tv, () => AE.game.phase !== 'hide' || AE.game.hiders.every(e => e.locked), null, 3000)); k++)
      for (const i of HI) if (await tv$(i => AE.game.phase === 'hide' && !AE.game.E[i].locked, i)) await tapB(phones[i], 1, 71 + i + k * 7);
    ok('Everyone LOCKED IN: the hide ends early and the hunter turns round', await waitFor(tv, () => AE.game.phase === 'turn' || AE.game.phase === 'hunt', null, 10000), JSON.stringify(await tv$(() => AE.game.hiders.map(e => e.locked))));
    ok("The hunter's phone gets a stick and FIRE; the hidden get TAUNT", await waitFor(phones[H1], () => /FIRE/.test(document.querySelector('.bigb[data-i="0"]')?.textContent || '')) && (await Promise.all(HI.map(i => waitFor(phones[i], () => /TAUNT/.test(document.querySelector('.bigb[data-i="0"]')?.textContent || ''))))).every(Boolean));
    await waitFor(tv, () => AE.game.phase === 'hunt', null, 8000);
    const V = HI[1];
    await tv$(i => { const e = AE.game.E[i]; AE.game.aimAt(e.x, e.y); }, V); await tapB(phones[H1], 0, 70);
    ok('FIRE on a hidden friend: they fall off the wall', await waitFor(tv, i => AE.game.E[i].shot, V, 6000), JSON.stringify(await tv$(i => [AE.game.E[i].x, AE.game.E[i].y, AE.game.scope, AE.game.ammo], V)));
    ok('...and their phone turns into HAUNT', await waitFor(phones[V], () => /HAUNT/.test(document.getElementById('scr').textContent), null, 6000));
    await tapB(phones[V], 0, 71);
    ok('HAUNT rattles something near the scope', await waitFor(tv, () => !!AE.game.lastHaunt && AE.game.lastHaunt.wob > 0, null, 6000));
    { const w = HI[2], p0 = await tv$(i => AE.game.E[i].pts, w); await tapB(phones[w], 0, 72);
      ok('TAUNT wiggles your thing for 2 points', await waitFor(tv, ([i, p]) => AE.game.E[i].pts >= p + 2, [w, p0], 6000)); }
    { const d = await tv$(() => { const G = AE.game, far = G.D.find(d => !d.broken && G.hiders.every(e => Math.hypot(e.x - d.x, e.y - d.y) > 2.5)); G.aimAt(far.x, far.y); return far.i; });
      await tv.waitForTimeout(800); await tapB(phones[H1], 0, 73);
      ok('A miss smashes whatever was really there', await waitFor(tv, i => AE.game.D[i].broken, d, 6000)); }
    await tv.waitForTimeout(250); await tv.screenshot({ path: 'tests/out/tv-prophunt-hunt.png' });
    { const w = HI[3], a = await tv$(async i => { const G = AE.game, e = G.E[i], at = () => [e.x, e.dy, e.wob]; const p = at(); await new Promise(r => setTimeout(r, 900)); return [p, at()]; }, w);
      ok('A hidden thing nobody touches holds perfectly still', a[0].join() === a[1].join() && a[0][2] === 0, JSON.stringify(a)); }
    { const w = HI[3], b0 = await tv$(() => { const G = AE.game; G.dark(); return G.ammo; }), ran = await waitFor(phones[w], () => /RUN!/.test(document.getElementById('scr').textContent), null, 8000);
      ok('LIGHTS OUT: the hidden phones say RUN!, and the rifle does not fire in the dark', ran && await tv$(b => AE.game.darkness <= 0 || (!AE.game.fire() && AE.game.ammo === b), b0));
      ok('...and the lights come back on with the hunt still going', await waitFor(tv, () => AE.game.phase === 'hunt' && AE.game.darkness === 0, null, 12000)); }
    ok('PROP HUNT draws in under 150 draw calls (the scope too)', (await draws()) < 150, await draws());
    await tv$(() => AE.game.skip());
    ok('Round over: the survivors pop out, then the rifle goes to someone else', await waitFor(tv, () => AE.game.phase === 'reveal', null, 6000) && await waitFor(tv, h => AE.game.round === 2 && AE.game.phase === 'hide' && AE.game.E.indexOf(AE.game.hunter) !== h, H1, 15000));
    for (let k = 0; k < 30 && await tv$(() => AE.state === 'game'); k++) { await tv$(() => AE.game && AE.game.skip()); await tv.waitForTimeout(400); }
    ok('After the last round: final scores, then the drinks card', await waitFor(tv, () => AE.state === 'drinks' && !!AE.card, null, 20000));
    { const r = await tv$(() => AE.card.rows.map(r => [r.take, r.give, !!r.win])); ok('Getting shot is a sip; the top score hands out 3', r[V][0] >= 1 && r.some(x => x[1] === 3 && x[2]) && r.every(x => x[0] <= 4), JSON.stringify(r)); } }
  }
  // ================= LIQUID =================
  if (section('liquid')) {
  await tally();
  await play('liquid');
  ok('LIQUID starts: seven puddles at the top of the mountain, the race is on', await waitFor(tv, () => AE.state === 'game' && AE.game.def.id === 'liquid' && AE.game.R.length === 7 && AE.game.phase === 'race', null, 25000));
  ok('Every phone gets a stick, FREEZE and HOP', (await Promise.all(phones.map(p => waitFor(p, () => /FREEZE/.test(document.querySelector('.bigb[data-i="0"]')?.textContent || '') && /HOP/.test(document.querySelector('.bigb[data-i="1"]')?.textContent || ''))))).every(Boolean));
  { await tv$(() => { const G = AE.game, s = G.CO.secs.find(x => x.id === 'snow'); G.place(1, 32, (s.s0 + s.s1) / 2); });
    const b = phones[1].locator('.bigb[data-i="0"]'); await b.dispatchEvent('pointerdown', { pointerId: 61, pointerType: 'touch', bubbles: true });
    ok('Holding FREEZE turns you into an ice cube', await waitFor(tv, () => AE.game.R[1].form === 1, null, 5000));
    await b.dispatchEvent('pointerup', { pointerId: 61, pointerType: 'touch', bubbles: true });
    ok('...and letting go melts you back to water', await waitFor(tv, () => AE.game.R[1].form === 0, null, 5000)); }
  { await tv$(() => { const G = AE.game, s = G.CO.secs.find(x => x.id === 'snow'); G.place(2, -32, s.s0 + 20); });
    await tapB(phones[2], 1, 62);
    ok('HOP jumps', await waitFor(tv, () => AE.game.R[2].hopCd > 0, null, 5000)); }
  { const s0 = await tv$(() => { const G = AE.game, cl = G.CO.cliffs[0]; let x = 30; while (Math.abs(x - G.CO.c(cl.s)) < 13) x -= 12; G.place(3, x, cl.s - 1.2, { vs: 14 }); return G.R[3].splats; });
    ok('Going off a cliff onto rock is a SPLAT', await waitFor(tv, s => AE.game.R[3].splats > s, s0, 6000), JSON.stringify(await tv$(() => { const r = AE.game.R[3]; return [r.st, r.s, r.air]; })));
    ok('...and the puddle pulls itself back together', await waitFor(tv, () => AE.game.R[3].st === 'race', null, 6000)); }
  { await tv$(() => { const G = AE.game, gt = G.grates[0]; G.place(4, gt.x, gt.s); });
    ok('Water rolling onto a storm drain goes down it', await waitFor(tv, () => AE.game.R[4].drains > 0, null, 5000));
    ok('...and shoots out of a pipe far below the road', await waitFor(tv, () => AE.game.R[4].st === 'race' && AE.game.R[4].s > AE.game.CO.exitS, null, 6000)); }
  { const ok1 = await tv$(() => { const G = AE.game, sc = G.CO.secs.find(x => x.id === 'hot'); for (let s = sc.s0 + 5; s < sc.s1 - 5; s += 1) for (let x = -44; x < 44; x += 1) if (G.CO.hot(x, s) && G.CO.hot(x, s + 2) && G.CO.hot(x + 1.5, s) && G.CO.hot(x - 1.5, s)) { G.place(5, x, s, { vol: 0.36 }); return true; } return false; });
    ok('Water on hot rock boils away into a cloud', ok1 && await waitFor(tv, () => AE.game.R[5].evaps > 0, null, 6000));
    ok('...and rains back down on the mountain', await waitFor(tv, () => AE.game.R[5].st === 'race', null, 8000)); }
  { await tv$(() => { const G = AE.game, d = G.CO.dams[1]; G.place(1, G.CO.c(d.s), d.s - 6, { vs: 6 }); G.drive(1, { x: 0, y: 1 }); });
    ok('Held against a beaver dam, a puddle leaks through it instead of standing there for good', await waitFor(tv, () => { const r = AE.game.R[1]; return r.s > AE.game.CO.dams[1].s + 2; }, null, 15000), JSON.stringify(await tv$(() => { const r = AE.game.R[1]; return [r.st, r.s, AE.game.CO.dams[1].s]; })));
    await tv$(() => AE.game.drive(1, null)); }
  { const n0 = await tv$(() => { const G = AE.game, p = G.plow, r = G.R[6]; p.x = -10; p.dir = 1; G.place(6, p.x + p.dir * 1, p.s - 0.6, { up: 1.2 }); r.vy = 4; return r.splats; });
    ok('Landing on the plow throws you up and on, it does not flatten you', await waitFor(tv, () => AE.game.R[6].plowHops > 0, null, 4000) && await tv$(n => AE.game.R[6].splats === n, n0), JSON.stringify(await tv$(() => { const r = AE.game.R[6]; return [r.st, r.s, r.y, r.vs, r.splats, r.plowHops, r.lefts]; }))); }
  await tv.screenshot({ path: 'tests/out/tv-liquid.png' });
  ok('LIQUID draws in under 150 draw calls', (await draws()) < 150, await draws());
  // Nobody else is carried down to the bowl: with the winner 1.5 m from it, everyone far behind was lifted to 15 m short of
  // it, and whether they then ran in before LAST DROP's 6 seconds were up went by the machine's pace (two did on GitHub,
  // and the check below, which is about those who never get there, failed twice in a row).
  await tv$(() => { const G = AE.game; for (let i = 1; i < G.R.length; i++) G.R[i].grace = 1e9; G.place(0, 0, G.FIN - 1.5, { vs: 12 }); });
  ok('First into the punch bowl wins and starts LAST DROP', await waitFor(tv, () => AE.game.R[0].place === 1 && AE.game.lastT > 0, null, 6000));
  ok('LAST DROP runs out, and the drinks card opens', await waitFor(tv, () => AE.state === 'drinks' && !!AE.card, null, 40000));
  // (the fourth of each row: never got there. One who took a drain earlier can still run in by itself, and drinks by its own rule)
  { const r = await tv$(() => AE.card.rows.map(r => [r.take, r.give, !!r.win, /Never made it/.test(r.note || '')])); ok('First into the bowl hands out 3; anyone who never got there drinks 2 or more; the splat is a sip more', r[0][1] === 3 && r[0][2] && r.slice(1).every(x => !x[2] && (!x[3] || x[0] >= 2)) && r.slice(1).some(x => x[3]) && r[3][0] >= (r[3][3] ? 3 : 1), JSON.stringify(r)); }
  }
  // ================= TRENCH =================
  if (section('trench')) {
  await tally();
  await play('trench');
  ok('TRENCH starts with its opening scene: seven soldiers in the trench', await waitFor(tv, () => AE.state === 'game' && AE.game.def.id === 'trench' && AE.game.F.length === 7 && AE.game.phase === 'cine' && AE.game.cineName === 'open', null, 20000));
  ok('During a scene every phone gets SKIP', (await Promise.all(phones.map(p => waitFor(p, () => /SKIP/.test(document.querySelector('.bigb')?.textContent || ''), null, 8000)))).every(Boolean));
  const skipScene = async (id0) => { for (let i = 0; i < 4; i++) await tapB(phones[i], 0, id0 + i).catch(() => { }); };
  await skipScene(70);
  ok('Half the squad pressing SKIP skips it: push 1, OVER THE TOP', await waitFor(tv, () => AE.game.phase === 'play' && AE.game.stage === 1, null, 15000), JSON.stringify(await tv$(() => [AE.game.phase, AE.game.stage, AE.game.cineName])));
  ok('Then every phone gets a stick, DIVE and its own job\'s move', (await Promise.all(phones.map((p, i) => waitFor(p, w => !!document.getElementById('zl') && /DIVE/.test(document.querySelector('.bigb[data-i="0"]')?.textContent || '') && (document.querySelector('.bigb[data-i="1"]')?.textContent || '').includes(w), ['GRENADE', 'FULL AUTO', 'PATCH UP', 'BIG ONE', 'DYNAMITE', 'CALL SHELLS', 'BIG SHOT'][i], 8000)))).every(Boolean));
  await phones[5].screenshot({ path: 'tests/out/phone-trench.png' }); await phones[1].screenshot({ path: 'tests/out/phone-trench-2.png' });
  { const sm = await smallText(); ok("TRENCH's words on the TV read from the couch: none under 13 px", !sm.length, JSON.stringify(sm)); }
  { await tv$(() => AE.game.place(1, -3, 2)); const z0 = await tv$(() => AE.game.F[1].z), za = await phones[1].locator('#zl').boundingBox(), ax = za.x + za.width / 2, ay = za.y + za.height / 2;
    await phones[1].mouse.move(ax, ay); await phones[1].mouse.down(); await phones[1].mouse.move(ax, ay - 60, { steps: 4 });
    ok('The left stick walks your soldier forward', await waitFor(tv, z => AE.game.F[1].z < z - 0.8 || AE.game.F[1].down, z0, 8000), JSON.stringify(await tv$(() => [AE.game.F[1].z, AE.seats.ctl(AE.seats.list[1]).y]))); await phones[1].mouse.up(); }
  await tv$(() => { const G = AE.game; G.place(0, 0, 0); G.F[0].hp = 100; G.spawn('rifle', 0, -4.5, { st: 'hold' }); });
  ok('Your gun fires by itself at the closest enemy', await waitFor(tv, () => AE.game.F[0].kills > 0, null, 8000), JSON.stringify(await tv$(() => [AE.game.F[0].kills, AE.game.F[0].down])));
  { await tv$(() => { const G = AE.game, f = G.F[1]; G.clear(); G.place(1, 0, 1); f.hp = 100; f.face = 0; f.diveT = 0; f.z0 = f.z; });
    await tapB(phones[1], 0, 72); ok('DIVE throws your soldier a couple of metres the way they face', await waitFor(tv, () => AE.game.F[1].z - AE.game.F[1].z0 > 1.4 && AE.game.F[1].dive <= 0, null, 6000), JSON.stringify(await tv$(() => [AE.game.F[1].z, AE.game.F[1].z0, AE.game.F[1].diveT]))); }
  { await tv$(() => { const G = AE.game, f = G.F[0]; G.clear(); G.place(0, 0, 1); f.down = false; f.hp = 100; f.actT = 0; f.k0 = f.kills; for (let i = 0; i < 4; i++) G.spawn('rifle', -0.9 + i * 0.6, -5.5, { st: 'hold', hpK: 3 }); });
    await tapB(phones[0], 1, 73); ok('The job\'s move: the rifleman\'s GRENADE takes several at once, and then has to load', await waitFor(tv, () => AE.game.F[0].kills - AE.game.F[0].k0 >= 3 && AE.game.F[0].actT > 0, null, 9000), JSON.stringify(await tv$(() => [AE.game.F[0].kills, AE.game.F[0].k0, AE.game.F[0].actT]))); }
  { const w = await tv$(() => { const G = AE.game, w = G.WIRE.find(w => !w.cut && !w.gate && w.z === -6 && Math.abs(w.x) > 3); G.place(4, w.x, w.z); return G.WIRE.indexOf(w); });
    ok('Standing in the wire cuts it (the sapper is quick)', await waitFor(tv, i => AE.game.WIRE[i].cut, w, 8000)); }
  await tv$(() => { const f = AE.game.F[3]; AE.game.place(3, 4, -2); AE.game.shell(4, -2, { T: 0.4, dmg: 400, r: 1.5 }); });
  ok('A shell landing on you puts you down', await waitFor(tv, () => AE.game.F[3].down, null, 5000));
  ok('...and your phone lets you crawl, shout, or come back from the rear', await waitFor(phones[3], () => /DOWN/.test(document.getElementById('pmsg').textContent) && /HELP/.test(document.querySelector('.bigb[data-i="0"]')?.textContent || '') && /COME BACK/.test(document.querySelector('.bigb[data-i="1"]')?.textContent || ''), null, 5000));
  await tv$(() => { const f = AE.game.F[3]; AE.game.place(2, f.x + 0.9, f.z); });
  ok('The medic next to a downed friend gets them back up fast', await waitFor(tv, () => !AE.game.F[3].down && AE.game.F[2].revives > 0, null, 6000));
  await tv$(() => { const G = AE.game; G.place(6, 9, 6); G.F[6].inv = 0; G.down(6); });
  ok('COME BACK: a reinforcement is spent and you walk up from the rear', await (async () => { const t0 = await tv$(() => AE.game.tickets); await waitFor(tv, () => AE.game.F[6].downT > 1.3 || !AE.game.F[6].down, null, 6000); for (let i = 0; i < 4 && await tv$(() => AE.game.F[6].down); i++) await tapB(phones[6], 1, 74 + i).catch(() => { }); return await waitFor(tv, t => !AE.game.F[6].down && AE.game.tickets < t, t0, 5000); })());
  await tv$(() => { const G = AE.game; for (const f of G.F) f.inv = 3; G.down(5); });
  await tv$(() => { for (const nst of AE.game.NESTS) if (nst.stage === 1) { nst.hp = 1; AE.game.shell(nst.x, nst.z - 0.6, { own: 'p', T: 0.3, r: 1.6, dmg: 20 }); } });
  ok('Silencing both machine guns takes the first trench, and the next scene rolls', await waitFor(tv, () => AE.game.stage === 2 && AE.game.phase === 'cine' && AE.game.cineName === 's2', null, 10000), JSON.stringify(await tv$(() => [AE.game.stage, AE.game.phase, AE.game.NESTS.map(n => n.hp)])));
  await waitFor(phones[0], () => /SKIP/.test(document.querySelector('.bigb')?.textContent || ''), null, 6000); await skipScene(80);
  ok('A new push has everybody back on their feet', await tv$(() => AE.game.F.every(f => !f.down && !f.out && f.hp === 100)));
  ok('Push 2: THE CROSSROADS', await waitFor(tv, () => AE.game.phase === 'play' && AE.game.stage === 2, null, 15000));
  await tv.screenshot({ path: 'tests/out/tv-trench.png' });
  ok('TRENCH draws in under 200 draw calls', (await draws()) < 200, await draws());
  await tv$(() => { const G = AE.game; G.clear(); G.cap = 0.9; for (let i = 0; i < 3; i++) G.place(i, G.CAP.x + (i - 1) * 0.8, G.CAP.z + 0.5); });
  ok('Standing on the flag takes the crossroads, and push 3 starts with OLD THUNDER', await waitFor(tv, () => AE.game.stage === 3 && AE.game.phase === 'cine', null, 15000), JSON.stringify(await tv$(() => [AE.game.cap, AE.game.stage, AE.game.phase])));
  await waitFor(phones[0], () => /SKIP/.test(document.querySelector('.bigb')?.textContent || ''), null, 6000); await skipScene(90);
  await waitFor(tv, () => AE.game.phase === 'play' && AE.game.stage === 3, null, 15000);
  // (the rest of the squad comes into the pit too: nobody may walk more than a screen ahead of the last soldier, and with
  // the other four left 29 m behind, under fire, the third planter was held back to within 0.4 m of missing its charge.
  // The three planters are stood up and shielded like a soldier just dragged back up: a planter shot down on the way
  // in plants nothing, and the push has been firing at them since the scene ended)
  await tv$(() => { const G = AE.game; G.clear(); G.F.forEach((f, i) => { if (i > 2) G.place(i, (i - 4.5) * 1.3, -95); else { f.down = false; f.out = false; f.hp = 100; f.inv = 4; f.rev = 0; f.bleed = 0; f.help.visible = false; } }); G.CH.forEach((c, i) => { c.p = 0.97; G.place(i, c.x, c.z); }); });
  ok('Three charges on the gun: GET CLEAR!', await waitFor(tv, () => AE.game.fuse > 0, null, 8000), JSON.stringify(await tv$(() => AE.game.CH.map(c => [+c.p.toFixed(2), !!c.done]))));
  await tv$(() => { const G = AE.game; G.clear(); G.F.forEach((f, i) => G.place(i, (i - 3) * 1.2, -84)); });
  ok('It blows: the ending scene, then the drinks card', await waitFor(tv, () => AE.game && AE.game.cineName === 'end', null, 12000) && await waitFor(tv, () => AE.state === 'drinks' && !!AE.card, null, 30000));
  { const r = await tv$(() => AE.card.rows.map(r => [r.take, r.give, !!r.win])); ok('The hero hands out 3; going down costs a sip', r.filter(x => x[1] === 3 && x[2]).length === 1 && r[3][0] >= 1, JSON.stringify(r)); }
  }
  // ================= PIXEL =================
  if (section('pixel')) {
  await tally();
  await play('pixel');
  ok('PIXEL starts: seven pixel mechs drop onto the grid and the fight is on', await waitFor(tv, () => AE.state === 'game' && AE.game.def.id === 'pixel' && AE.game.M.length === 7 && AE.game.phase === 'fight' && AE.game.M.every(m => m.alive), null, 20000));
  ok('Every phone gets two sticks (walk and aim)', (await Promise.all(phones.map(p => waitFor(p, () => !!document.getElementById('zl') && !!document.getElementById('sr'))))).every(Boolean));
  { const [, h, k, H] = await tv$(() => AE.game.px); ok('The world is drawn small and blown up into real pixels, each a whole number of the TV\'s', h >= 190 && h <= 432 && Number.isInteger(k) && h === Math.ceil(H / k), JSON.stringify([h, k, H])); }
  { const zr = await phones[1].locator('#zr').boundingBox(), ax = zr.x + zr.width / 2, ay = zr.y + zr.height / 2;
    await tv$(() => { AE.game.place(1, 0, 2); for (const i of [0, 2, 3, 4, 5, 6]) AE.game.place(i, -11 + i, -6); });
    await phones[1].mouse.move(ax, ay); await phones[1].mouse.down(); await phones[1].mouse.move(ax + 70, ay, { steps: 4 });
    ok('Holding the right stick turns the mech\'s guns that way', await waitFor(tv, () => { const h = AE.game.M[1].aimH; return Math.abs(Math.atan2(Math.sin(h - Math.PI / 2), Math.cos(h - Math.PI / 2))) < 0.45; }, null, 6000), await tv$(() => AE.game.M[1].aimH.toFixed(2)));
    await phones[1].mouse.up(); }
  await tv$(() => { for (const m of AE.game.M) m.idle = 0; });
  ok('The guns fire by themselves and hurt somebody', await waitFor(tv, () => AE.state !== 'game' || AE.game.M.some(m => m.hp < m.max || m.deaths > 0), null, 20000));
  { const zl = await phones[2].locator('#zl').boundingBox(), hx = zl.x + zl.width / 2, hy = zl.y + zl.height / 2; await phones[2].mouse.move(hx, hy); await phones[2].mouse.down(); await phones[2].mouse.move(hx - 70, hy, { steps: 3 }); // (this thumb stays on the stick through the blow-up)
    await tv$(() => { const G = AE.game; G.setKills(1, G.NEED[1] - 1); G.place(2, 4, 4); G.M[2].inv = 0; G.M[2].shield = 0; G.hit(2, 1, 999); });
    ok('A kill upgrades the killer\'s mech (MK I to MK II)', await waitFor(tv, () => AE.game.M[1].k === 1 && AE.game.M[2].deaths >= 1, null, 5000), JSON.stringify(await tv$(() => [AE.game.M[1].k, AE.game.M[1].kills, AE.game.M[2].deaths])));
    ok('The blown-up mech\'s phone says it is rebooting', await waitFor(phones[2], () => /REBOOTING/i.test(document.getElementById('scr').textContent), null, 5000));
    ok('...and it drops back in with two sticks again', await waitFor(tv, () => AE.game.M[2].alive, null, 10000) && await waitFor(phones[2], () => !!document.getElementById('sr'), null, 6000));
    ok('A thumb that never left the stick walks it again at once', await waitFor(tv, () => { const m = AE.game.M[2]; if (m.alive && m.drop <= 0 && m.x < -8) AE.game.place(2, 2, 5); return m.alive && m.drop <= 0 && m.vx < -2; }, null, 6000), JSON.stringify(await tv$(() => { const m = AE.game.M[2]; return [m.alive, m.drop, m.x, m.vx, AE.seats.ctl(m.seat).x]; })));
    await phones[2].mouse.up(); }
  { const r = await tv$(async () => { const G = AE.game, was = G.M.map(m => m.idle), T0 = G.left; for (const m of G.M) m.idle = 99; G.shots.length = 0; let n = 0; while (T0 - G.left < 0.5 && AE.game === G) { await new Promise(r => requestAnimationFrame(r)); n += G.shots.filter(s => s.own.idle > 10).length; } G.M.forEach((m, i) => m.idle = was[i]); return n; });
    ok('A phone nobody touches holds its fire: it cannot win asleep', r === 0, r); }
  ok('A block does not come back under a mech: it waits until the tile is free', await tv$(async () => { const G = AE.game, b = G.breakBlock(1); if (!b) return true; b.up = 0.3; G.place(4, b.x, b.z); for (let i = 0; i < 4; i++) await new Promise(r => requestAnimationFrame(r)); return b.up < 0.3; }));
  await tv$(() => { const G = AE.game, m = G.M[0]; G.place(0, -4, 3); m.shield = 0; G.spawnPick('shield', -3.6, 3); });
  ok('Walking onto a blue cube gives a shield', await waitFor(tv, () => AE.game.M[0].shield > 0, null, 6000));
  { const before = await tv$(() => { const G = AE.game, m = G.M[3]; G.place(3, 5, -3); m.inv = 0; m.shield = 0; m.hp = m.max; G.glitch(5, -3); return m.deaths; });
    ok('Standing on a glitching square hurts', await waitFor(tv, b => { const m = AE.game.M[3]; return m.hp < m.max || m.deaths > b; }, before, 6000)); }
  ok('A broken block falls to pixels', await tv$(() => { const b = AE.game.breakBlock(0); return !b || b.up === 0; }));
  await tv.screenshot({ path: 'tests/out/tv-pixel.png' });
  ok('PIXEL draws in under 150 draw calls', (await draws()) < 150, await draws());
  { await tv$(() => { const G = AE.game; G.setKills(0, G.NEED[4]); }); 
    ok('Enough kills make a MK V TITAN', await waitFor(tv, () => AE.game.M[0].k === 4, null, 4000));
    await tv$(() => { const G = AE.game, v = G.M[5]; G.place(5, 6, 5); if (!v.alive) v.alive = true; v.inv = 0; v.shield = 0; const t = G.M[0]; G.place(0, -6, 5); t.inv = 0; t.shield = 0; G.hit(0, null, 9999); G.hit(5, 0, 9999); }); // (the TITAN goes down with its last rocket still in the air)
    ok('A kill as a TITAN wins, and the champion stands in the picture even if it was blown up itself', await waitFor(tv, () => AE.state !== 'game' || (AE.game.phase === 'over' && AE.game.champ === AE.game.M[0] && AE.game.M[0].alive && AE.game.M[0].root.visible), null, 8000)); }
  ok('The fight ends and the drinks card opens', await waitFor(tv, () => AE.state === 'drinks' && !!AE.card, null, 30000));
  { const r = await tv$(() => AE.card.rows.map(r => [r.take, r.give, !!r.win])); ok('The champion hands out 3; every blow-up is a sip (3 at most)', r[0][1] === 3 && r[0][2] && r.slice(1).every(x => !x[2] && x[1] === 0 && x[0] <= 3) && r[2][0] >= 1, JSON.stringify(r)); }
  ok('The pixel HUD is gone after PIXEL', await tv$(() => !document.querySelector('.px-board')));
  }
  // ================= BUZZKILL =================
  if (section('buzzkill')) {
  await tally();
  await play('buzzkill');
  ok('BUZZKILL starts: one runner, six drones, seven views on the TV', await waitFor(tv, () => AE.state === 'game' && AE.game.def.id === 'buzzkill' && AE.game.D.length === 6 && AE.game.views.length === 7 && AE.game.phase === 'run', null, 20000));
  { const RI = await tv$(() => AE.seats.list.indexOf(AE.game.R.seat)), DI = (RI + 1) % 7, di = await tv$(i => AE.game.D.findIndex(d => d.seat === AE.seats.list[i]), DI);
    ok('The runner gets SPRINT and SWAT, the drones get DIVE and BOOM', await waitFor(phones[RI], () => /SPRINT/.test(document.getElementById('scr').textContent) && /SWAT/.test(document.getElementById('scr').textContent)) && (await Promise.all(phones.map((p, i) => i === RI ? true : waitFor(p, () => /DIVE/.test(document.getElementById('scr').textContent) && /BOOM/.test(document.getElementById('scr').textContent))))).every(Boolean));
    // (a bot runner stood behind a ring of parked cars in the garage until the bus had gone)
    ok('There is a way through to the bus from the start of every stretch, and a bot runner knows it', await tv$(() => AE.game.SECS.every(s => [0, -2, 2].some(x => AE.game.wayFrom(x, Math.min(s.z0, 0) - 2) >= 0))), JSON.stringify(await tv$(() => AE.game.SECS.map(s => AE.game.wayFrom(0, Math.min(s.z0, 0) - 2)))));
    await tv$(() => { AE.game.grace(999); AE.game.place(0, -2, 0); });
    { const z0 = await tv$(() => AE.game.R.z), za = await phones[RI].locator('#zl').boundingBox(), ax = za.x + za.width / 2, ay = za.y + za.height / 2;
      await phones[RI].mouse.move(ax, ay); await phones[RI].mouse.down(); await phones[RI].mouse.move(ax, ay - 60, { steps: 4 });
      ok('Stick UP runs the runner up the street', await waitFor(tv, z => AE.game.R.z < z - 2, z0, 8000), JSON.stringify(await tv$(() => [AE.game.R.z, AE.game.R.spd])));
      await phones[RI].mouse.up(); }
    await tv$(() => AE.game.arm());
    ok('The runner has a mirror in their picture', await tv$(() => { const m = document.querySelector('.bz-p.run .mir').getBoundingClientRect(), p = document.querySelector('.bz-p.run').getBoundingClientRect(); return m.width > 150 && m.left > p.left && m.right < p.right && m.top > p.top; }));
    // (drones used to fly into buildings within seconds, and came back inside one)
    for (const [name, x, z] of [['alley', 0, -100], ['garage', 0, -160], ['market', 0, -350]]) { await tv$(([x, z]) => { AE.game.place(x, z, 0); AE.game.D.forEach((d, i) => AE.game.putDrone(i, (i - 2.5) * 0.9, 3, z + 40)); }, [x, z]);
      ok(`Drones nobody steers find their own way in behind the runner (${name}), and none goes off`, await waitFor(tv, () => AE.game.D.every(d => d.alive && d.z - AE.game.R.z < 18 && d.z > AE.game.R.z && !AE.game.inBox(d.x, d.y, d.z, 0.1)), null, 12000), JSON.stringify(await tv$(() => AE.game.D.map(d => [d.alive, d.cause, +(d.z - AE.game.R.z).toFixed(1), +d.x.toFixed(1), +d.y.toFixed(1)])))); }
    { await tv$(i => { AE.game.place(0, -100, 0); AE.game.putDrone(i, 0, 3, -88); }, di); const za = await phones[DI].locator('#zl').boundingBox(), ax = za.x + za.width / 2, ay = za.y + za.height / 2;
      await phones[DI].mouse.move(ax, ay); await phones[DI].mouse.down(); await phones[DI].mouse.move(ax + 60, ay, { steps: 4 });
      ok('A drone\'s stick slides the drone, and a wall only bumps it', await waitFor(tv, i => AE.game.D[i].x > 1.7, di, 8000) && (await tv.waitForTimeout(700), await tv$(i => AE.game.D[i].alive && AE.game.D[i].x < 3.4, di)), JSON.stringify(await tv$(i => [AE.game.D[i].x, AE.game.D[i].alive, AE.game.D[i].cause], di)));
      await phones[DI].mouse.up(); }
    { const h0 = await tv$(i => { const G = AE.game; G.place(0, -20, 0); G.D.forEach((d, k) => G.putDrone(k, k === i ? 0 : 5, 3, k === i ? -8 : -4)); G.grace(0); return G.R.hearts; }, di);
      await tapB(phones[DI], 0, 60);
      ok('DIVE takes a drone lined up behind the runner into them: a heart', await waitFor(tv, ([h, i]) => AE.game.R.hearts < h && AE.game.D[i].cause === 'hit', [h0, di], 8000), JSON.stringify(await tv$(i => [AE.game.R.hearts, AE.game.D[i].st, AE.game.D[i].x, AE.game.D[i].z, AE.game.D[i].cause], di))); }
    ok('...and it is back in the air behind the runner', await waitFor(tv, i => AE.game.D[i].alive && AE.game.D[i].z > AE.game.R.z, di, 8000));
    { const h0 = await tv$(i => { const G = AE.game, R = G.R; G.place(0, -20, 0); G.grace(0); G.hold = i; G.putDrone(i, 1.8, 1.4, -20); return R.hearts; }, di);
      await tapB(phones[DI], 1, 61);
      ok('BOOM next to the runner takes a heart', await waitFor(tv, h => AE.game.R.hearts < h, h0, 5000), JSON.stringify(await tv$(i => [AE.game.R.hearts, AE.game.D[i].alive, AE.game.D[i].cause], di)));
      await tv$(() => AE.game.grace(999)); }
    { const k = (DI + 1) % 7 === RI ? (DI + 2) % 7 : (DI + 1) % 7, dk = await tv$(i => AE.game.D.findIndex(d => d.seat === AE.seats.list[i]), k);
      await tv$(i => { const G = AE.game; G.place(0, -24, 0); G.hold = i; G.putDrone(i, 0, 1.5, -21.6); }, dk); await tapB(phones[RI], 1, 62);
      if (!await waitFor(tv, i => !AE.game.D[i].alive, dk, 2500)) await tapB(phones[RI], 1, 63);
      ok('SWAT knocks a drone behind the runner out of the air', await waitFor(tv, i => AE.game.D[i].cause === 'swat', dk, 4000), JSON.stringify(await tv$(i => [AE.game.D[i].alive, AE.game.D[i].cause, AE.game.D[i].x, AE.game.D[i].z], dk)));
      ok('...and its pilot\'s screen goes to static', await waitFor(tv, i => AE.game.views.find(v => v.who === AE.game.D[i])?.p.classList.contains('dead') || AE.game.D[i].alive, dk, 3000)); }
    await tv$(() => { AE.game.hold = -1; });
    await tv.waitForTimeout(400); await tv.screenshot({ path: 'tests/out/tv-buzzkill.png' });
    ok('Seven views draw in under 200 draw calls', (await draws()) < 200, await draws());
    await tv$(() => { const G = AE.game; G.place(0, G.FIN - 0.5, 0); });
    ok('Reaching the bus: ESCAPED, and the round ends', await waitFor(tv, () => AE.game.phase === 'end' || AE.game.phase === 'over' || AE.state !== 'game', null, 5000));
    ok('One round (bzr=1): the drinks card opens', await waitFor(tv, () => AE.state === 'drinks' && !!AE.card, null, 20000));
    { const r = await tv$(() => AE.card.rows.map(r => [r.take, r.give, !!r.win]));
      ok('The runner who made the bus hands out 3 and wins; the swatted drone drinks', r[RI][1] === 3 && r[RI][2] && r.some((x, i) => i !== RI && x[0] >= 1), JSON.stringify(r)); } }
  }
  // ================= ABDUCTION =================
  if (section('abduction')) {
  await tally();
  await play('abduction');
  ok('ABDUCTION starts: a herd of real cows with six friends hidden in it, and one pilot', await waitFor(tv, () => AE.state === 'game' && AE.game.def.id === 'abduction' && AE.game.F.length === 7 && AE.game.F.filter(f => f.role === 'cow').length === 6 && AE.game.cows.length >= 20 && AE.game.phase === 'hunt', null, 20000));
  { const PL = await tv$(() => AE.game.pilot), H = [0, 1, 2, 3, 4, 5, 6].filter(i => i !== PL);
    ok('The pilot\'s phone gets a stick and BEAM', PL >= 0 && await waitFor(phones[PL], () => /BEAM/.test(document.querySelector('.bigb')?.textContent || ''), null, 6000));
    ok('Every cow\'s phone gets GRAZE and says which cow is theirs, and where it is', (await Promise.all(H.map(i => waitFor(phones[i], () => /GRAZE/.test(document.querySelector('.bigb')?.textContent || '') && /YOU: /.test(document.querySelector('.zhint')?.textContent || '') && /NEAR|FIELD/.test(document.getElementById('pmsg').textContent), null, 8000)))).every(Boolean));
    { const h = H[0], c0 = await tv$(i => { const c = AE.game.cowOf(i); AE.game.place(i, 0, 0); return [c.x, c.z]; }, h), za = await phones[h].locator('#zl').boundingBox(), ax = za.x + za.width / 2, ay = za.y + za.height / 2;
      await phones[h].mouse.move(ax, ay); await phones[h].mouse.down(); await phones[h].mouse.move(ax + 60, ay, { steps: 4 });
      ok('A cow\'s stick walks their cow (it turns, then plods)', await waitFor(tv, ([i, x0]) => AE.game.cowOf(i).x > x0 + 0.6, [h, c0[0]], 10000), JSON.stringify(await tv$(i => { const c = AE.game.cowOf(i); return [c.x, c.z, c.v, c.h]; }, h))); await phones[h].mouse.up();
      const b = phones[h].locator('.bigb[data-i="0"]'); await b.dispatchEvent('pointerdown', { pointerId: 61, pointerType: 'touch', bubbles: true });
      ok('Holding GRAZE puts its head down', await waitFor(tv, i => AE.game.cowOf(i).g > 0.5, h, 6000));
      ok('...a mouthful goes in its belly, and the phone sends it on to fresh grass', await waitFor(tv, i => AE.game.F[i].bites === 1, h, 8000) && await waitFor(phones[h], () => /fresh grass/i.test(document.querySelector('.bigb')?.textContent || ''), null, 6000)); await b.dispatchEvent('pointerup', { pointerId: 61, pointerType: 'touch', bubbles: true });
      // the stick pushed all the way only walks: running is a button of its own
      await tv$(i => { AE.game.place(i, -8, 0.5); AE.game.__top = 0; }, h); await phones[h].mouse.move(ax, ay); await phones[h].mouse.down(); await phones[h].mouse.move(ax + 70, ay, { steps: 3 });
      const top = () => tv$(async i => { let m = 0; for (let k = 0; k < 12; k++) { m = Math.max(m, AE.game.cowOf(i).v); await new Promise(r => setTimeout(r, 100)); } return m; }, h), walk = await top();
      await holdOn(phones[h], 1, 65); const ran = await waitFor(tv, i => AE.game.cowOf(i).v > 2.2, h, 6000); await letGo(phones[h], 65); await phones[h].mouse.up();
      ok('A stick pushed all the way walks like a cow, and RUN runs', walk > 0.6 && walk < 1.6 && ran, `${walk} ${ran}`); }
    { const x0 = await tv$(() => { AE.game.aim(0, 0); return AE.game.ufo.x; }), za = await phones[PL].locator('#zl').boundingBox(), ax = za.x + za.width / 2, ay = za.y + za.height / 2;
      await phones[PL].mouse.move(ax, ay); await phones[PL].mouse.down(); await phones[PL].mouse.move(ax - 60, ay, { steps: 4 });
      ok('The pilot\'s stick flies the saucer', await waitFor(tv, x => AE.game.ufo.x < x - 1, x0, 8000)); await phones[PL].mouse.up(); }
    // beam up a friend: their cow goes up, the TV says HUMAN, and they come back down as bait in some other cow
    const h1 = H[1]; await tv$(i => { const c = AE.game.cowOf(i); AE.game.place(i, 6, -1); for (const o of AE.game.cows) if (o !== c && !o.gone && Math.hypot(o.x - 6, o.z + 1) < 2.6) { o.x = -6; o.z = 2; } AE.game.aim(6, -1); }, h1);
    await tapB(phones[PL], 0, 62);
    ok('BEAM over a friend\'s cow lifts it into the saucer', await waitFor(tv, i => !!AE.game.beam && AE.game.beam.cow && AE.game.beam.cow.F === AE.game.F[i], h1, 6000));
    ok('...the TV shows HUMAN, and that friend is caught', await waitFor(tv, i => AE.game.F[i].caught === 1 && /HUMAN/.test(document.querySelector('.ab-card')?.textContent || ''), h1, 10000));
    ok('...and their phone says they are BAIT in a new cow', await waitFor(phones[h1], () => /BAIT: /.test(document.querySelector('.zhint')?.textContent || ''), null, 8000));
    await tv.screenshot({ path: 'tests/out/tv-abduction.png' }); await phones[h1].screenshot({ path: 'tests/out/phone-abduction.png' });
    ok('ABDUCTION draws in under 150 draw calls', (await draws()) < 150, await draws());
    // a friend in the beam mashes WRIGGLE and falls back out
    await waitFor(tv, () => AE.game.ready, null, 8000);
    const h2 = H[2]; await tv$(i => { const c = AE.game.cowOf(i); AE.game.place(i, -6, -3); for (const o of AE.game.cows) if (o !== c && !o.gone && Math.hypot(o.x + 6, o.z + 3) < 2.6) { o.x = 6; o.z = 3; } AE.game.aim(-6, -3); }, h2);
    await tv.waitForTimeout(300); await tapB(phones[PL], 0, 63);
    await waitFor(phones[h2], () => /WRIGGLE/.test(document.querySelector('.bigb')?.textContent || ''), null, 6000);
    // one tap per TV frame (taps inside one slow frame count once), and the beam is held low so a slow machine can't run it out
    for (let k = 0; k < 14 && !(await tv$(i => AE.game.F[i].escapes > 0, h2)); k++) { const m = await tv$(i => { const b = AE.game.beam; if (b && b.st === 'lift') b.t = Math.min(b.t, 0.6); return AE.game.F[i].mash; }, h2); await tapB(phones[h2], 0, 70 + k); await waitFor(tv, ([i, m]) => AE.game.F[i].mash > m || AE.game.F[i].escapes > 0, [h2, m], 1500); }
    ok('Mashing WRIGGLE in the beam drops you back in the field', await waitFor(tv, i => AE.game.F[i].escapes === 1 && AE.game.F[i].role === 'cow', h2, 6000), JSON.stringify(await tv$(i => [AE.game.F[i].mash, AE.game.F[i].role, AE.game.beam && AE.game.beam.st], h2)));
    // beam a real cow: the pilot owes a drink
    await waitFor(tv, () => AE.game.ready, null, 8000);
    await tv$(() => { const c = AE.game.cows.find(o => !o.gone && !o.F); c.x = 9; c.z = -2; for (const o of AE.game.cows) if (o !== c && !o.gone && Math.hypot(o.x - 9, o.z + 2) < 2.6) { o.x = -9; o.z = -1; } c.freeze = 9; AE.game.aim(9, -2); });
    await tv.waitForTimeout(300); await tapB(phones[PL], 0, 64);
    ok('Beaming up a real cow says COW, and the pilot owes a drink', await waitFor(tv, p => AE.game.F[p].wasted === 1 && /COW/.test(document.querySelector('.ab-card')?.textContent || ''), PL, 10000));
    // a last beam that hits nothing ends the pass (it used to leave a saucer with no beams hanging there until the clock ran out)
    await waitFor(tv, () => AE.game.ready, null, 8000); await tv$(() => { const G = AE.game; for (const c of G.cows) if (!c.gone && c.x > 6) c.x = -4; G.dropBeams(1); G.aim(13.5, 0); G.fire(); });
    ok('A last beam that hits dirt ends the pass', await waitFor(tv, () => AE.game.phase === 'over' || AE.state === 'drinks', null, 8000));
    ok('The pass over: the drinks card opens', await waitFor(tv, () => AE.state === 'drinks' && !!AE.card, null, 30000));
    { const r = await tv$(() => AE.card.rows.map(r => [r.take, r.give, !!r.win])); ok('The beamed-up friend drinks; the pilot drinks for the real cow', r[h1][0] >= 1 && r[PL][0] >= 1 && r.some(x => x[2]), JSON.stringify(r)); } }
  }
  // ================= DRUNK SURGEON =================
  if (section('surgeon')) {
  await tally();
  await play('surgeon');
  ok('DRUNK SURGEON starts: seven gloved hands over the first patient', await waitFor(tv, () => AE.state === 'game' && AE.game.def.id === 'surgeon' && AE.game.F.length === 7 && !!document.querySelector('.hud-surgeon .mon canvas'), null, 20000));
  { const want = ['CUT', 'GRAB', 'MOP', 'STAPLE', 'ZAP', 'JAB', 'GRAB'];
    ok('Every phone gets a stick and its own tool\'s button (one each, so no SWAP with seven)', (await Promise.all(phones.map((p, i) => waitFor(p, w => !!document.getElementById('zl') && (document.querySelector('.bigb[data-i="0"]')?.textContent || '').startsWith(w) && !document.querySelector('.bigb[data-i="1"]'), want[i])))).every(Boolean)); }
  ok('The scalpel\'s phone says what to do', await waitFor(tv, () => AE.game.phase === 'cut', null, 15000) && await waitFor(phones[0], () => /SCALPEL/.test(document.getElementById('pmsg').textContent), null, 6000));
  await tv$(() => { const G = AE.game; G.F.forEach((f, i) => G.place(i, -3 + i * 0.3, -1.2)); const [x, z] = G.linePt(3); G.place(0, x, z); });
  await holdOn(phones[0], 0, 60);
  ok('Holding CUT on the dotted line cuts it', await waitFor(tv, () => AE.game.cut[3], null, 6000), JSON.stringify(await tv$(() => [AE.game.tip(0), AE.game.linePt(3)])));
  await letGo(phones[0], 60);
  await tv$(() => AE.game.finishCut());
  ok('The whole line cut opens him up', await waitFor(tv, () => AE.game.phase === 'work', null, 6000));
  { const k = await tv$(() => { const G = AE.game, it = G.items.find(x => x.kind === 'obj' && x.state === 'in' && !x.stuck); G.place(1, it.x, it.z); return it.k; });
    await holdOn(phones[1], 0, 61);
    ok('Holding GRAB with the tongs on a swallowed thing picks it up', await waitFor(tv, () => !!AE.game.F[1].held, null, 6000), k);
    await tv$(() => { const G = AE.game; G.place(1, G.BIN.x, G.BIN.z); }); await tv.waitForTimeout(300); await letGo(phones[1], 61);
    ok('...and letting go over the bin bins it', await waitFor(tv, k => AE.game.items.some(x => x.k === k && x.state === 'binned'), k, 6000)); }
  { const k = await tv$(() => { const G = AE.game, it = G.items.find(x => x.stuck); G.place(0, it.x, it.z); return it.k; });
    await holdOn(phones[0], 0, 67);
    ok('Holding CUT on a thing that is stuck cuts it loose', await waitFor(tv, k => { const G = AE.game, it = G.items.find(x => x.k === k && x.kind === 'obj'); if (it.stuck) G.place(0, it.x, it.z); return !it.stuck; }, k, 8000), k); await letGo(phones[0], 67); }
  await tv$(() => { const G = AE.game, c = G.items.find(x => x.kind === 'live'); G.F.forEach((f, i) => G.place(i, 2.8, -1.1 + (i % 3) * 0.2)); G.place(1, c.x, c.z); });
  await holdOn(phones[1], 0, 68);
  ok('Grabbing the live crab gets you pinched, not the crab', await waitFor(tv, () => AE.game.F[1].stun > 0 && !AE.game.F[1].held, null, 6000)); await letGo(phones[1], 68);
  await tv$(() => { const G = AE.game, c = G.items.find(x => x.kind === 'live'); G.place(1, 2.8, -1.1); G.place(4, c.x, c.z); });
  await holdOn(phones[4], 0, 69); await waitFor(tv, () => { const G = AE.game, c = G.items.find(x => x.kind === 'live'); G.place(4, c.x, c.z); return G.F[4].charge >= 0.95; }, null, 6000); await letGo(phones[4], 69);
  ok('A charged ZAP knocks the crab out, and that is no blunder', await waitFor(tv, () => AE.game.items.some(x => x.kind === 'live' && x.dazed > 0), null, 5000) && await tv$(() => AE.game.F[4].blunders === 0));
  ok('...and the tongs\' phones hear about it', await waitFor(phones[1], () => /CRAB/.test(document.getElementById('pmsg').textContent), null, 6000));
  await tv$(() => { const G = AE.game; G.F[5].over = 0; G.sleep = 0.4; G.place(5, G.PORT.x, G.PORT.z); });
  await holdOn(phones[5], 0, 70);
  ok('Holding JAB tops the sleep up, and holding on after it is full is an overdose: flatline', await waitFor(tv, () => { const G = AE.game; G.place(5, G.PORT.x, G.PORT.z); return G.flat && G.F[5].blunders === 1; }, null, 9000)); await letGo(phones[5], 70);
  await tv$(() => { const G = AE.game; G.wake(); G.place(5, G.PORT.x, G.PORT.z); });
  ok('When he wakes up the syringe\'s phone says so', await waitFor(phones[5], () => /AWAKE/i.test(document.getElementById('pmsg').textContent), null, 6000));
  await holdOn(phones[5], 0, 62);
  // awake, he jostles the hands at random: keep the needle on the IV port while JAB is held (on the couch a friend steers back)
  ok('Holding JAB on the IV puts him back to sleep', await waitFor(tv, () => { const G = AE.game; if (!G.awake) return true; G.place(5, G.PORT.x, G.PORT.z); return false; }, null, 6000));
  await letGo(phones[5], 62);
  await tv$(() => { const G = AE.game, h = G.heart(); if (!G.flat) G.flatline(); G.F.forEach((f, i) => i !== 4 && G.place(i, 2.8, -1.2 + (i % 3) * 0.2)); G.place(4, h.x, h.z); });
  for (let k = 0; k < 2; k++) { await holdOn(phones[4], 0, 63 + k); await waitFor(tv, () => AE.game.F[4].charge >= 0.95, null, 5000); await letGo(phones[4], 63 + k); await waitFor(tv, n => AE.game.shocks >= n, k + 1, 4000); }
  ok('A flatline: two charged ZAPs on the heart start it again', await waitFor(tv, () => !AE.game.flat && AE.game.shocks >= 2, null, 4000), JSON.stringify(await tv$(() => [AE.game.flat, AE.game.shocks])));
  await tv$(() => { const G = AE.game; G.bleed(-0.5, 0.42); G.place(3, -0.5, 0.42); });
  await tapB(phones[3], 0, 65);
  ok('A tap of STAPLE on a bleeder shuts it', await waitFor(tv, () => AE.game.bleeders.length === 0, null, 6000));
  await tv$(() => { const G = AE.game, p = G.puddles[0]; if (p) G.place(2, p.x, p.z); });
  await holdOn(phones[2], 0, 66);
  ok('Holding MOP with the sponge mops the blood up', await waitFor(tv, () => AE.game.puddles.length === 0, null, 8000));
  await letGo(phones[2], 66);
  await tv.screenshot({ path: 'tests/out/tv-surgeon.png' });
  ok('DRUNK SURGEON draws in under 200 draw calls', (await draws()) < 200, await draws());
  await tv$(() => AE.game.clearWork());
  ok('Everything done: close him up, and the stapler gets the marks', await waitFor(tv, () => AE.game.phase === 'close', null, 6000) && await waitFor(phones[3], () => /shut/i.test(document.getElementById('pmsg').textContent), null, 6000));
  await tv$(() => AE.game.staple());
  ok('Every staple in: SAVED', await waitFor(tv, () => AE.game.saved === 1, null, 6000));
  ok('Then another round, and the next patient', await waitFor(tv, () => AE.game.caseI === 1 && AE.game.phase !== 'saved', null, 12000));
  ok('Every tool has moved on to the next hand, on the phone too', await tv$(() => AE.game.F.map(f => f.tool).join()) === 'tongs,sponge,stapler,paddles,syringe,tongs,scalpel' && await waitFor(phones[6], () => (document.querySelector('.bigb[data-i="0"]')?.textContent || '').startsWith('CUT'), null, 6000));
  await waitFor(tv, () => AE.game.phase === 'cut', null, 12000); await tv$(() => { AE.game.nurse = true; });
  ok('Nobody touches the scalpel\'s phone: the nurse takes that hand and gets on with it', await waitFor(tv, () => AE.game.F[6].nap && AE.game.cut.filter(Boolean).length > 3, null, 40000));
  { const za = await phones[6].locator('#zl').boundingBox(), ax = za.x + za.width / 2, ay = za.y + za.height / 2; await phones[6].mouse.move(ax, ay); await phones[6].mouse.down(); await phones[6].mouse.move(ax + 50, ay, { steps: 4 });
    ok('...until its player moves the stick', await waitFor(tv, () => !AE.game.F[6].nap, null, 8000)); await phones[6].mouse.up(); await tv$(() => { AE.game.nurse = false; }); }
  await tv$(() => AE.game.kill());
  ok('Run him dry and it is TIME OF DEATH', await waitFor(tv, () => AE.game.lost === 1, null, 12000));
  ok('Two patients (one lost): the shift ends and the drinks card opens', await waitFor(tv, () => AE.state === 'drinks' && !!AE.card, null, 30000));
  { const r = await tv$(() => AE.card.rows.map(r => [r.take, r.give, !!r.win])); ok('A lost patient is a sip each, and one of two saved is not a win', r.length === 7 && r.every(x => x[0] >= 1 && !x[2]), JSON.stringify(r)); }
  }
  // ================= WEDDING CRASHERS =================
  if (section('wedding')) {
  await tally();
  await play('wedding');
  ok('WEDDING CRASHERS starts: seven crashers at the side door, the bride\'s mom on patrol', await waitFor(tv, () => AE.state === 'game' && AE.game.def.id === 'wedding' && AE.game.Cs.length === 7 && AE.game.phase === 'sneak', null, 20000));
  ok('Every phone gets a stick and BLEND IN', (await Promise.all(phones.map(p => waitFor(p, () => /BLEND IN/.test(document.querySelector('.bigb')?.textContent || ''))))).every(Boolean));
  await tv$(() => AE.game.place(0, 12, -10.3));
  ok('Waiting at the bar gets a drink poured', await waitFor(tv, () => AE.game.Cs[0].carry, null, 8000));
  await tv$(() => AE.game.place(0, -18.3, 10));
  ok('Carrying it out the side door smuggles it out', await waitFor(tv, () => AE.game.Cs[0].score === 1 && AE.game.total === 1 && !AE.game.Cs[0].carry, null, 6000));
  await tv.screenshot({ path: 'tests/out/tv-wedding.png' });
  ok('WEDDING CRASHERS draws in under 150 draw calls', (await draws()) < 150, await draws());
  ok('...and no words on the TV are under 13 px', !(await smallText()).length, JSON.stringify(await smallText()));
  await waitFor(tv, () => !AE.game.mom.tgt && AE.game.mom.pause <= 0, null, 12000);
  await tv$(() => { const G = AE.game, m = G.mom; G.place(1, m.x + Math.sin(m.look) * 1.6, m.z + Math.cos(m.look) * 1.6); G.spot(1); });
  ok('Spotted: the bride\'s mom charges and throws the crasher out', await waitFor(tv, () => AE.game.Cs[1].caught === 1 && !AE.game.W.some(w => w.tgt === AE.game.Cs[1]), null, 12000) && await waitFor(tv, () => { const c = AE.game.Cs[1]; return c.x < -17 && c.z > 8.5; }, null, 3000));
  await waitFor(tv, () => AE.game.mom.pause <= 0 && !AE.game.mom.tgt, null, 5000);
  await tv$(() => AE.game.place(2, 0, 1)); await holdOn(phones[2], 0, 80);
  ok('BLEND IN on the dance floor: the crasher dances', await waitFor(tv, () => AE.game.Cs[2].blend && AE.game.Cs[2].ch.st.move === 'dance', null, 5000));
  await tv$(() => { const G = AE.game; G.mom.x = 13.25; G.mom.z = 0.25; G.mom.pause = 0; G.spot(2); });
  ok('Dancing on the dance floor loses her', await waitFor(tv, () => AE.game.Cs[2].spotted > 0 && AE.game.mom.tgt !== AE.game.Cs[2], null, 6000) && await tv$(() => AE.game.Cs[2].caught === 0));
  await letGo(phones[2], 80);
  await waitFor(tv, () => AE.game.W.every(w => !w.tgt), null, 12000);
  await tv$(() => AE.game.toast());
  ok('Somebody taps a glass: THE TOAST, everybody freezes', await waitFor(tv, () => AE.game.toastS.st === 'freeze' && /NOBODY MOVE/.test(document.querySelector('.hud-wedding .toast').textContent), null, 8000));
  await tv$(() => AE.game.place(3, -8.2, -2));
  { // stand somebody still right in front of a watcher who is not chasing: during the toast that is what a guest does
    const s = await tv$(() => { const G = AE.game, w = G.W.find(w => !w.tgt); if (!w || G.toastS.st !== 'freeze') return null; const c = G.Cs[5]; G.toastS.t = 3; c.sus = 0.1; for (let i = 0, a = w.look; i < 5; i++) G.place(5, w.x + Math.sin(a) * 2.4, w.z + Math.cos(a) * 2.4); const t0 = G.toastS.t; return { t0, spotted: c.spotted }; });
    ok('Standing still for the toast is safe, even right in front of her', !!s && await waitFor(tv, t0 => AE.game.toastS.st !== 'freeze' || AE.game.toastS.t < t0 - 0.8, s.t0, 8000) && await tv$(n => AE.game.Cs[5].spotted === n && AE.game.Cs[5].sus <= 0.1, s.spotted), JSON.stringify(s));
    await tv$(() => { AE.game.place(5, -18.3, 10); AE.game.toastS.t = 2; }); }
  ok('Moving during the toast gets you spotted', await waitFor(tv, () => { const G = AE.game, c = G.Cs[3]; if (G.toastS.st === 'freeze') c.vx = 4; return c.spotted > 0 || c.sus >= 0.85; }, null, 8000));
  await tv$(() => AE.game.bouquet());
  await waitFor(tv, () => AE.game.bq.fly <= 0, null, 6000);
  await tv$(() => { const G = AE.game; G.place(4, G.bq.x, G.bq.z); });
  ok('The bride throws the bouquet, and catching it is worth 2', await waitFor(tv, () => AE.game.Cs[4].bouquets === 1 && AE.game.Cs[4].score === 2, null, 6000));
  await tv$(() => { const G = AE.game; if (!G.doubles) G.double(); G.W.forEach(w => { w.pause = 30; w.tgt = null; w.st = 'patrol'; }); G.place(6, 12, -10); });
  ok('Last round: the bartender pours a double', await waitFor(tv, () => AE.game.Cs[6].carry && AE.game.Cs[6].load === 2, null, 8000));
  { const had = await tv$(() => { const v = AE.game.Cs[6].score; AE.game.place(6, -18.3, 10); return v; }); ok('...and it counts twice out of the door', await waitFor(tv, v => AE.game.Cs[6].score === v + 2, had, 6000)); }
  await tv$(() => AE.game.end());
  ok('Last call: the drinks card opens', await waitFor(tv, () => AE.state === 'drinks' && !!AE.card, null, 20000));
  { const r = await tv$(() => AE.card.rows.map(r => [r.take, r.give, !!r.win])); ok('Thrown out is a sip; the best smuggler hands out 2', r.length === 7 && r[1][0] >= 1 && r[4][2] && r.every(x => x[2] ? x[1] === 2 : x[1] === 0) && r.every(x => x[0] <= 3), JSON.stringify(r)); }
  await waitFor(tv, () => AE.card.phase === 'tally', null, 12000);
  }
  // ================= GOD'S EYE =================
  if (section('godseye')) {
  await tally();
  await play('godseye');
  ok('GOD\'S EYE starts: one friend is the computer, the other six run', await waitFor(tv, () => AE.state === 'game' && AE.game.def.id === 'godseye' && AE.game.F.length === 7 && AE.game.op >= 0 && AE.game.F.filter(f => f.role === 'run').length === 6 && AE.game.phase === 'hunt', null, 20000));
  { const OP = await tv$(() => AE.game.op), R = [0, 1, 2, 3, 4, 5, 6].filter(i => i !== OP);
    // everyone stands still somewhere out of the way, in a row along the top, unless a check moves them
    const park = () => tv$(R => R.forEach((i, k) => AE.game.place(i, -11 + k * 1.3, -6.2)), R);
    await park();
    ok('The computer\'s phone gets a stick, a power button and NEXT', await waitFor(phones[OP], () => /LASER/.test(document.querySelector('.bigb[data-i="0"]')?.textContent || '') && /NEXT/.test(document.querySelector('.bigb[data-i="1"]')?.textContent || ''), null, 6000));
    ok('Every runner\'s phone gets a stick and DASH', (await Promise.all(R.map(i => waitFor(phones[i], () => /DASH/.test(document.querySelector('.bigb')?.textContent || ''), null, 8000)))).every(Boolean));
    { const h = R[0]; await tv$(i => AE.game.place(i, -5.4, 1.2), h); const x0 = await tv$(i => AE.game.F[i].x, h), za = await phones[h].locator('#zl').boundingBox(), ax = za.x + za.width / 2, ay = za.y + za.height / 2;
      await phones[h].mouse.move(ax, ay); await phones[h].mouse.down(); await phones[h].mouse.move(ax + 60, ay, { steps: 4 });
      ok('A runner\'s stick runs them around', await waitFor(tv, ([i, x]) => AE.game.F[i].x > x + 0.6, [h, x0], 8000)); await phones[h].mouse.up(); }
    { const x0 = await tv$(() => { AE.game.aim(0, 0); return AE.game.cur.x; }), za = await phones[OP].locator('#zl').boundingBox(), ax = za.x + za.width / 2, ay = za.y + za.height / 2;
      await phones[OP].mouse.move(ax, ay); await phones[OP].mouse.down(); await phones[OP].mouse.move(ax - 60, ay, { steps: 4 });
      ok('The computer\'s stick flies the targeting eye', await waitFor(tv, x => AE.game.cur.x < x - 1, x0, 8000)); await phones[OP].mouse.up(); }
    await tv$(() => { const G = AE.game; G.hold = true; G.pick(0); G.cd.fill(0); }); await phones[OP].waitForTimeout(300); // (hold: the recharging stands still) pick() sends the phone a fresh screen: let it land before tapping
    { let nx = false; for (let t = 0; t < 3 && !nx; t++) { await tapB(phones[OP], 1, 80); nx = await waitFor(tv, () => AE.game.sel !== 0, null, 1500); } } // a tap on a screen being swapped can be lost: tap again only if nothing changed
    ok('NEXT swaps to the next power (and the phone says which)', await waitFor(tv, () => AE.game.sel === 1, null, 5000) && await waitFor(phones[OP], () => /CAR/.test(document.querySelector('.bigb[data-i="0"]')?.textContent || ''), null, 5000));
    ok('NEXT goes past the powers that are still charging', await tv$(() => { const G = AE.game; G.cd[2] = 5; G.pick(1); const a = G.nextSel(); G.cd[2] = 0; const b = G.nextSel(); G.pick(1); return a === 3 && b === 2; }));
    // an operator who does nothing: the city drives itself until they touch the phone again
    { await tv$(() => { AE.game.nap = 0.4; }); const on = await waitFor(tv, () => AE.game.auto, null, 6000); await tv$(() => { AE.game.nap = 1e9; }); let off = false;
      for (let t = 0; t < 4 && !off; t++) { await tapB(phones[OP], 1, 82); off = await waitFor(tv, () => !AE.game.auto, null, 1500); }
      ok('A computer nobody touches drives itself, and one tap takes it back', on && off, JSON.stringify([on, off])); }
    await tv$(() => { AE.game.hold = false; });
    // the LASER, fired from the phone, on a runner standing still
    await park(); const h1 = R[1];
    await tv$(i => { const G = AE.game; G.place(i, 5.2, -1.6); G.aim(5.2, -1.6); G.cd[0] = 0; G.pick('laser'); }, h1);
    await waitFor(phones[OP], () => /LASER/.test(document.querySelector('.bigb[data-i="0"]')?.textContent || '') && /READY/.test(document.querySelector('.bigb[data-i="0"]')?.textContent || ''), null, 5000);
    await tapB(phones[OP], 0, 81);
    ok('LASER on a runner who does not move puts them DOWN', await waitFor(tv, i => AE.game.F[i].down && AE.game.F[i].hits === 1, h1, 8000), JSON.stringify(await tv$(() => [AE.game.LASERS.map(l => l.on), AE.game.cd])));
    ok('...and their phone says DOWN with a HELP! button', await waitFor(phones[h1], () => /HELP/.test(document.querySelector('.bigb')?.textContent || ''), null, 6000));
    const h2 = R[2]; await tv$(([i, j]) => { const G = AE.game, f = G.F[j]; G.place(i, f.x + 0.8, f.z); }, [h2, h1]);
    ok('A friend standing next to them reboots them', await waitFor(tv, ([i, j]) => !AE.game.F[j].down && AE.game.F[i].revives === 1, [h2, h1], 8000));
    ok('...and the reboot is a point', await tv$(i => AE.game.F[i].pts >= 1, h2));
    // a hacked CAR down the road a runner is standing on
    await park(); const h3 = R[3]; await tv$(i => { AE.game.place(i, 0.5, 4.2); AE.game.use('car', 0, 4.2); }, h3);
    ok('A hacked CAR runs down a runner standing in its road', await waitFor(tv, i => AE.game.F[i].down, h3, 8000));
    await tv.screenshot({ path: 'tests/out/tv-godseye.png' }); await phones[OP].screenshot({ path: 'tests/out/phone-godseye.png' });
    ok('GOD\'S EYE draws in under 150 draw calls', (await draws()) < 150, await draws());
    { const x0 = await tv$(i => { const f = AE.game.F[i]; AE.game.place(i, 0, 2.6); return f.x; }, h3), za = await phones[h3].locator('#zl').boundingBox(), ax = za.x + za.width / 2, ay = za.y + za.height / 2, c0 = await tv$(i => AE.game.F[i].x, h3);
      await phones[h3].mouse.move(ax, ay); await phones[h3].mouse.down(); await phones[h3].mouse.move(ax - 60, ay, { steps: 4 });
      ok('Somebody who is DOWN can crawl', await waitFor(tv, ([i, x]) => AE.game.F[i].down && AE.game.F[i].x < x - 0.4, [h3, c0], 8000), x0); await phones[h3].mouse.up(); }
    // a CAGE keeps whoever is inside it in
    await park(); const h4 = R[4]; await tv$(i => { AE.game.place(i, -5.2, 1.4); AE.game.use('cage', -5.2, 1.4); }, h4);
    await tv.waitForTimeout(300); await tv$(i => AE.game.place(i, -1.2, 1.4), h4); await tv.waitForTimeout(300);
    ok('A runner inside the CAGE can not get out', await tv$(([i]) => { const f = AE.game.F[i], c = AE.game.cage; return !!c && Math.hypot(f.x - c.x, f.z - c.z) < 2.4; }, [h4]));
    // a hunter DRONE goes for the nearest runner
    await park(); const h5 = R[5]; await tv$(i => { AE.game.place(i, 5, 2.6); AE.game.use('drone', 3.4, 2.6); }, h5);
    ok('A hunter DRONE catches a runner who stands still', await waitFor(tv, i => AE.game.F[i].down, h5, 10000));
    // a drone led into the computer's own laser
    { const h6 = R[0]; await park(); const l0 = await tv$(i => { const G = AE.game; G.place(i, 9, -2.4); G.use('laser', 5.6, -2.4); G.use('drone', 5.6, -2.4); return G.F[i].lured; }, h6);
      ok('A drone caught in the laser is gone, and a point for whoever it was after', await waitFor(tv, l => AE.game.F.reduce((s, f) => s + f.lured, 0) > l && !AE.game.DRONES.some(d => d.on), l0, 8000)); }
    const end = await tv$(R => { const down = R.filter(i => AE.game.F[i].down); AE.game.skip(); return down; }, R);
    ok('Time up: the round ends and the drinks card opens', await waitFor(tv, () => AE.state === 'drinks' && !!AE.card, null, 30000));
    { const r = await tv$(() => AE.card.rows.map(r => [r.take, r.give, !!r.win])); ok('Down at the end is a sip; the computer drinks one for every two still standing', R.every(i => r[i][0] === (end.includes(i) ? 1 : 0)) && end.length > 0 && r[OP][0] === Math.ceil((6 - end.length) / 2) && r.some(x => x[2]), JSON.stringify([end, r])); } }
  }
  // ================= SUPER MECH =================
  if (section('mech')) {
  await tally();
  await play('mech');
  ok('SUPER MECH starts: one of the seven drives the mech, the other six are the crew, all three pieces are on, wrecked cars stand in the yard', await waitFor(tv, () => { const G = AE.game; return AE.state === 'game' && G.def.id === 'mech' && G.phase === 'fight' && G.pilotIndex >= 0 && G.crewIdx.length === 6 && G.M.stage === 0 && G.cars.length >= 5; }, null, 20000));
  { const PL = await tv$(() => AE.game.pilotIndex), CI = await tv$(() => AE.game.crewIdx), pp = phones[PL], btn = (p, i, re) => waitFor(p, ([i, re]) => new RegExp(re).test(document.querySelector(`.bigb[data-i="${i}"]`)?.textContent || ''), [i, re], 8000);
    // everyone well out of the way along the front, the mech wherever the check wants it, and nobody flat on their back
    const lineUp = (x, z, h) => tv$(([p, ci, x, z, h]) => { const G = AE.game; for (const f of G.F) { f.ko = 0; f.air = null; f.y = 0; f.climb = -1; } G.M.fist = G.M.jump = G.M.laser = null; G.M.y = 0; G.rockets.length = 0; G.place(p, x, z, h); ci.forEach((i, k) => G.place(i, -14 + k * 1.2, 9)); }, [PL, CI, x, z, h]);
    ok('The pilot\'s phone gets SMASH and ROCKETS; the crew get THROW and DIVE', await btn(pp, 0, 'SMASH') && await btn(pp, 1, 'ROCKETS') && (await Promise.all(CI.map(i => btn(phones[i], 0, 'THROW').then(a => a && btn(phones[i], 1, 'DIVE'))))).every(Boolean));
    await tv$(() => { AE.game.clearTanks(); AE.game.clearCars(); }); await lineUp(-6, 0, Math.PI / 2);
    { const x0 = await tv$(() => AE.game.M.x), za = await pp.locator('#zl').boundingBox(), ax = za.x + za.width / 2, ay = za.y + za.height / 2;
      await pp.mouse.move(ax, ay); await pp.mouse.down(); await pp.mouse.move(ax + 60, ay, { steps: 4 });
      ok('The stick walks the mech', await waitFor(tv, a => AE.game.M.x > a + 1, x0, 8000)); await pp.mouse.up(); }
    const [C0, C1, C2, C3, C4] = CI;
    await lineUp(0, -2, 0); await tv$(c => { const G = AE.game; G.place(c, 5, 3); G.tank(5, 3); }, C0);
    ok('Running over a propane tank picks it up, and the phone says THROW it at the mech', await waitFor(tv, c => AE.game.F[c].held === 'tank', C0, 6000) && await waitFor(phones[C0], () => /at the mech/i.test(document.getElementById('scr').textContent), null, 6000));
    await holdB(phones[C0], 0, 80);
    if (!await waitFor(tv, () => AE.game.M.hits > 0, null, 4000)) { await tv$(c => { AE.game.F[c].held = 'tank'; }, C0); await holdB(phones[C0], 0, 81); }
    ok('THROW lobs it onto the mech and the KNOCKDOWN bar fills', await waitFor(tv, () => AE.game.M.hits > 0 && AE.game.M.knock > 0, null, 6000), JSON.stringify(await tv$(() => [AE.game.M.hits, AE.game.M.knock, AE.game.bombs.length])));
    { const r = await tv$(c => { const M = AE.game.M; M.knock = 0; AE.game.hit(2, c); const a = M.knock; AE.game.hit(0, c); return [a, M.knock]; }, C0);
      ok('A hit from behind fills it twice as much as one from the front', r[0] === 2 && r[1] === 3, JSON.stringify(r)); }
    await lineUp(0, -2, 0); await tv$(c => { AE.game.place(c, 0, 2.6); AE.game.M.fistCd = 0; }, C1); await tv.waitForTimeout(200);
    await holdB(pp, 0, 82);
    ok('SMASH: the glove flies out and flattens whoever stands in front of the mech', await waitFor(tv, c => AE.game.F[c].kos >= 1, C1, 6000), JSON.stringify(await tv$(c => [AE.game.F[c].x, AE.game.F[c].z, AE.game.M.fist, AE.game.M.fistCd], C1)));
    ok('...and their phone says FLATTENED', await waitFor(phones[C1], () => /FLATTENED/.test(document.getElementById('scr').textContent), null, 6000));
    { const sm = await smallText(); ok("...and DOWN beside their name on the TV reads from the couch: no words under 13 px", !sm.length, JSON.stringify(sm)); }
    { const r = await tv$(([a, b]) => { const G = AE.game, F = G.F; F[a].ko = 0.9; F[a].air = null; F[a].y = 0; G.place(a, 11, 7); G.place(b, 11.4, 7); return F[b].saves; }, [C1, C2]);
      ok('A friend who runs over to them picks them up at once', await waitFor(tv, ([a, b, s]) => AE.game.F[a].ko <= 0 && AE.game.F[b].saves > s, [C1, C2, r], 6000)); }
    { await tv$(c => { const f = AE.game.F[c]; f.ko = 60; f.air = null; f.y = 0; AE.game.place(c, 12, -7); }, C1); const asked = await btn(phones[C1], 0, 'GET UP'), k0 = await tv$(c => AE.game.F[c].ko, C1), t0 = await tv$(() => AE.game.tR);
      let n = 0; for (; n < 8; n++) { const f0 = await tv$(() => KIT.renderer.info.render.frame); await holdB(phones[C1], n % 2, 200 + n); await waitFor(tv, f => KIT.renderer.info.render.frame > f + 1, f0, 4000); }
      const r = await tv$(([c, k0, t0]) => (k0 - AE.game.F[c].ko) - (AE.game.tR - t0), [C1, k0, t0]); await tv$(c => { AE.game.F[c].ko = 0.01; }, C1);
      ok('A flattened friend gets up sooner by mashing GET UP', asked && r > 0.8, JSON.stringify([asked, r])); }
    await lineUp(8, 0, 0); await tv$(c => { const G = AE.game; G.clearTanks(); G.tank(-10, 0); G.place(c, -10, 0); }, C1); await waitFor(tv, c => AE.game.F[c].held === 'tank', C1, 6000);
    { await holdB(phones[C1], 0, 220); await tv.waitForTimeout(600); const r = await tv$(c => [AE.game.F[c].held, AE.game.bombs.length], C1); ok('THROW from too far away keeps the tank in hand', r[0] === 'tank' && r[1] === 0, JSON.stringify(r)); await tv$(c => { AE.game.F[c].held = ''; }, C1); }
    await lineUp(0, -4, 0); await tv$(c => { const G = AE.game; G.clearCars(); G.car(0, -0.4); G.place(c, 0, 6.5); G.F[c].safe = 0; G.F[c].kos = 0; G.M.fistCd = 0; }, C2);
    await tv$(() => AE.game.smash());
    ok('A punched car slides off and flattens somebody standing far behind it', await waitFor(tv, c => AE.game.F[c].kos >= 1, C2, 6000), JSON.stringify(await tv$(c => [AE.game.cars.map(k => [k.x, k.z, k.vz]), AE.game.F[c].x, AE.game.F[c].z], C2)));
    await tv$(() => { AE.game.clearCars(); AE.game.M.powerCd = 0; }); await lineUp(0, -4, 0); await btn(pp, 1, 'rain'); await holdB(pp, 1, 83);
    ok('ROCKETS put red rings under the crew', await waitFor(tv, () => AE.game.rockets.length > 0, null, 6000));
    await tv$(c => AE.game.place(c, 9, -5), C3); await holdB(phones[C3], 1, 84);
    ok('DIVE rolls', await waitFor(tv, c => AE.game.F[c].dive > 0 || AE.game.F[c].diveCd > 0, C3, 6000));
    await lineUp(12, 3, 0); await tv$(c => { const G = AE.game; G.quiet(); G.hook(-9, -8); G.place(c, -9, -8); }, C3);
    { const got = await waitFor(tv, c => AE.game.C.by === AE.game.F[c], C3, 6000), t0 = await tv$(() => AE.game.tR); await waitFor(tv, t => AE.game.tR > t + 0.6, t0, 6000);
      ok('The tow hook can be taken however far away the mech is, and stays in hand', got && await tv$(c => AE.game.C.by === AE.game.F[c], C3)); await tv$(c => { const G = AE.game; G.F[c].held = ''; G.C.by = null; G.C.st = 'wait'; G.C.t = 1e9; }, C3); }
    // the cable: the test carries the runner round the mech in steps, as their thumb would
    await lineUp(0, 0, 0); await tv$(c => { const G = AE.game; G.quiet(); G.hook(5, 0); G.place(c, 5, 0); }, C4);
    ok('The tow hook is picked up by running over it, and the phone says to run round the legs', await waitFor(tv, c => AE.game.C.by === AE.game.F[c], C4, 6000) && await waitFor(phones[C4], () => /KEEP RUNNING/.test(document.getElementById('scr').textContent), null, 6000));
    for (let k = 1; k <= 8 && !(await tv$(() => AE.game.M.down > 0)); k++) { const a0 = await tv$(() => AE.game.C.acc); await tv$(([c, k]) => AE.game.place(c, Math.cos(k * 0.8) * 5, Math.sin(k * 0.8) * 5), [C4, k]); await waitFor(tv, a => AE.game.M.down > 0 || Math.abs(AE.game.C.acc - a) > 0.4, a0, 4000); }
    ok('One lap round its legs trips it: the mech is DOWN, the crew\'s phones say CLIMB, the pilot\'s says BUCK', await tv$(c => AE.game.M.down > 0 && AE.game.F[c].trips === 1, C4) && await btn(phones[C3], 0, 'CLIMB') && await btn(pp, 0, 'BUCK'));
    // two climb on by their own button; one of them holds on when it bucks
    const climb = async (c, id) => { for (let t = 0; t < 3; t++) { await tv$(c => { const G = AE.game, f = G.F[c]; if (f.climb < 0) { f.ko = 0; f.air = null; G.place(c, G.M.x + 3.2, G.M.z); } }, c); await tv.waitForTimeout(150); await holdB(phones[c], 0, id + t); if (await waitFor(tv, c => AE.game.F[c].climb >= 0, c, 2500)) return true; } return false; };
    ok('CLIMB next to it puts you on the mech', await climb(C3, 85) && await climb(C0, 90));
    { const d0 = await tv$(c => AE.game.F[c].dmg, C3); await btn(phones[C3], 0, 'RIP'); await holdB(phones[C3], 0, 95);
      ok('...and RIP tears at the piece', await waitFor(tv, ([c, d]) => AE.game.F[c].dmg > d + 0.3 && AE.game.M.seg < AE.game.SEG, [C3, d0], 6000)); }
    await tv.screenshot({ path: 'tests/out/tv-mech.png' });
    { const hb = phones[C0].locator('.bigb[data-i="1"]'); await hb.dispatchEvent('pointerdown', { pointerId: 96, pointerType: 'touch', bubbles: true });
      const held = await waitFor(tv, c => AE.game.F[c].hold, C0, 4000); await tv$(() => { AE.game.M.buckCd = 0; }); await holdB(pp, 0, 97);
      const off = await waitFor(tv, c => AE.game.F[c].climb < 0, C3, 6000) || (await holdB(pp, 0, 98), await waitFor(tv, c => AE.game.F[c].climb < 0, C3, 6000));
      ok('BUCK throws off whoever is not holding on, and nobody else', held && off && await tv$(c => AE.game.F[c].climb >= 0, C0));
      await phones[C0].evaluate(id => dispatchEvent(new PointerEvent('pointerup', { pointerId: id, pointerType: 'touch' })), 96); }
    { const sm = await smallText(); ok("SUPER MECH's words on the TV read from the couch: none under 13 px", !sm.length, JSON.stringify(sm)); }
    ok('SUPER MECH draws in under 150 draw calls', (await draws()) < 150, await draws());
    await tv$(c => { AE.game.M.seg = 0.1; AE.game.hit(0, c); }, C0);
    ok('The rocket arm comes off: the mech gets up and the pilot\'s second button is JUMP', await waitFor(tv, () => AE.game.M.stage === 1 && AE.game.M.down <= 0, null, 4000) && await btn(pp, 1, 'JUMP'));
    await waitFor(tv, () => AE.game.F.every(f => !f.air), null, 6000); await lineUp(0, -5, 0); await tv$(c => { const G = AE.game; G.place(c, 0, 4); G.F[c].safe = 0; G.F[c].kos = 0; G.power(); }, C2);
    ok('The jump jets land it on somebody', await waitFor(tv, c => AE.game.F[c].kos >= 1 && AE.game.M.z > 0, C2, 6000), JSON.stringify(await tv$(() => [AE.game.M.x, AE.game.M.z, AE.game.M.jump])));
    { await lineUp(-9, 0, 0); const r = await tv$(c => { const G = AE.game, M = G.M; G.place(c, 9, 0); G.power(); M.jump.x1 = 9; M.jump.z1 = 0; M.jump.t = 0.6; M.jump.up = true; M.x = -7; M.y = 5; G.goDown(); return [M.x, M.y, M.down > 0]; }, C1);
      ok('Knocked down in the middle of a jump it falls where it is, not where it was going', r[0] === -7 && r[1] === 5 && r[2] && await waitFor(tv, () => AE.game.M.y === 0 && Math.abs(AE.game.M.x + 7) < 0.1, null, 6000), JSON.stringify(r)); await tv$(() => { AE.game.M.down = 0; }); }
    { await lineUp(0, -6, 0); await tv$(([a, b]) => { const G = AE.game; G.setStage(2); G.car(0, 1); G.place(a, 0, 6); G.place(b, 0, -2.6); for (const c of [a, b]) { G.F[c].safe = 0; G.F[c].kos = 0; } G.power(); }, [C1, C2]);
      const lit = await waitFor(tv, c => AE.game.F[c].kos >= 1, C2, 6000), r = await tv$(c => AE.game.F[c].kos, C1); ok('The laser burns whoever stands in it, and a car in its way covers whoever is behind it', lit && r === 0, JSON.stringify([lit, r])); }
    await tv$(() => AE.game.finishOff());
    ok('The heart comes out: the mech is scrap and the drinks card opens', await waitFor(tv, () => AE.state === 'drinks' && !!AE.card, null, 30000));
    { const r = await tv$(() => AE.card.rows.map(r => [r.take, r.give, !!r.win]));
      ok('The crew wins: the pilot drinks 3, the best wrecker hands out 3, the flattened drink', !r[PL][2] && r[PL][0] === 3 && CI.every(i => r[i][2]) && CI.some(i => r[i][1] === 3) && r[C2][0] >= 1, JSON.stringify(r)); } }
  }
  // ================= HEY BUDDY =================
  if (section('basement')) {
  await tally();
  await play('basement');
  ok('HEY BUDDY starts: seven jobs in seven rooms, nine views on the TV, the night begins', await waitFor(tv, () => AE.state === 'game' && AE.game.def.id === 'basement' && AE.game.SS.filter(S => S.job).length === 7 && new Set(AE.game.SS.map(S => S.room.id)).size === 7 && AE.game.views.length === 9 && AE.game.phase === 'night', null, 20000), await tv$(() => AE.game && AE.game.phase));
  { const sm = await smallText(); ok("HEY BUDDY's words on the TV read from the couch: none under 13 px", !sm.length, JSON.stringify(sm)); }
  { const ph = await tv$(() => Object.fromEntries(AE.game.SS.map((S, i) => [S.job, { i, p: AE.seats.list.indexOf(S.seat), btn: AE.game.JOBS[S.job].btn }])));
    ok('Every phone gets its job\'s button and LIGHT', (await Promise.all(Object.values(ph).map(j => waitFor(phones[j.p], b => document.getElementById('scr').textContent.includes(b) && /LIGHT/.test(document.getElementById('scr').textContent), j.btn)))).every(Boolean), JSON.stringify(Object.fromEntries(Object.entries(ph).map(([k, j]) => [k, j.p]))));
    const press = async (p, i, id) => { await phones[p].locator(`.bigb[data-i="${i}"]`).dispatchEvent('pointerdown', { pointerId: id, pointerType: 'touch', bubbles: true }); };
    const release = (p, id) => phones[p].evaluate(id => dispatchEvent(new PointerEvent('pointerup', { pointerId: id, pointerType: 'touch', bubbles: true })), id);
    { const k = ph.keg; let got = false;
      for (let a = 0; a < 3 && !got; a++) { await tv$(i => { const t = AE.game.st(i); t.out = 0; t.fill = 0; t.wait = false; }, k.i); await press(k.p, 0, 91 + a); await waitFor(tv, i => AE.game.st(i).fill >= 0.83, k.i, 8000); await release(k.p, 91 + a); got = await waitFor(tv, i => AE.game.SS[i].pints >= 1, k.i, 3000); }
      ok('THE KEG: hold POUR and let go between the lines pours a pint', got, JSON.stringify(await tv$(i => [AE.game.st(i).fill, AE.game.st(i).res, AE.game.SS[i].pints], k.i))); }
    { const b = ph.breaker; let got = false;
      for (let a = 0; a < 3 && !got; a++) { await tv$(i => { const t = AE.game.st(i); t.hold = true; t.a = t.z; t.lock = 0; AE.game.power = 0.5; }, b.i); await holdB(phones[b.p], 0, 94 + a); got = await waitFor(tv, i => AE.game.power > 0.6 && AE.game.SS[i].work >= 1, b.i, 3000); }
      await tv$(i => { AE.game.st(i).hold = false; }, b.i);
      ok('THE BREAKER BOX: FLIP with the needle in the green puts power back', got, JSON.stringify(await tv$(() => AE.game.power))); }
    { const w = ph.washer;
      await tv$(i => { AE.game.buddyAt(i, 'creep'); }, w.i);
      ok('...and the phone turns red and says which button', await waitFor(phones[w.p], () => /LIGHT!/.test(document.getElementById('scr').textContent) && /at your door/.test(document.getElementById('scr').textContent), null, 6000));
      ok('BUDDY in your doorway: the panel goes red', await waitFor(tv, i => AE.game.views[i].p.classList.contains('danger'), w.i, 4000));
      await press(w.p, 1, 97);
      ok('Hold LIGHT: you turn round, shine it on BUDDY, and it backs off', await waitFor(tv, i => AE.game.SS[i].repels >= 1 && AE.game.B[0].st === 'flee', w.i, 8000), JSON.stringify(await tv$(i => [AE.game.SS[i].look, AE.game.SS[i].light, AE.game.B[0].st, AE.game.B[0].glare], w.i)));
      await release(w.p, 97);
      ok('...and the flashlight battery ran down a bit', await tv$(i => AE.game.SS[i].batt < 1, w.i)); }
    { const c = ph.cams, v = ph.keg;
      // the map: the stick steps from the west hall to the row of rooms, and along it
      const at = () => tv$(i => AE.game.CAMS[AE.game.st(i).c].id, c.i), from = await tv$(i => { const t = AE.game.st(i); t.c = AE.game.camOf('hallW'); t.gx = 0; t.armed = true; return t.c; }, c.i);
      const za = await phones[c.p].locator('#zl').boundingBox(), ax = za.x + za.width / 2, ay = za.y + za.height / 2;
      await phones[c.p].evaluate(([x, y]) => { const e = document.querySelector('#zl'), o = (t, y) => new PointerEvent(t, { pointerId: 66, pointerType: 'touch', bubbles: true, clientX: x, clientY: y }); e.dispatchEvent(o('pointerdown', y)); e.dispatchEvent(o('pointermove', y - 70)); dispatchEvent(o('pointermove', y - 70)); }, [ax, ay]); const up = await waitFor(tv, ([i, f]) => AE.game.st(i).c !== f, [c.i, from], 5000), top = await at(); await letGo(phones[c.p], 66);
      ok('THE CAMERAS: the stick moves over the map of the house (up from the west hall is the storage)', up && top === 'storage', top);
      await tv$(([ci, vi]) => { const G = AE.game; G.buddyAt(vi, 'creep'); const t = G.st(ci); t.c = G.camOf('stairs'); t.cd = 0; }, [c.i, v.i]);
      await holdB(phones[c.p], 0, 97);
      ok('LURE on a camera BUDDY is not on does nothing', await tv$(i => AE.game.SS[i].saves === 0 && AE.game.B[0].st === 'creep', c.i));
      let got = false; for (let a = 0; a < 3 && !got; a++) { await tv$(([ci, vi]) => { const G = AE.game, t = G.st(ci); t.c = G.camOf(G.SS[vi].room.id); t.cd = 0; }, [c.i, v.i]); await holdB(phones[c.p], 0, 98 + a); got = await waitFor(tv, i => AE.game.SS[i].saves >= 1, c.i, 3000); }
      ok('Find BUDDY at a friend\'s door and LURE sends it off down the hall (a save)', got && await tv$(() => ['lure', 'look'].includes(AE.game.B[0].st)), JSON.stringify(await tv$(() => [AE.game.B[0].st, AE.game.SS.map(S => S.saves).join('')]))); }
    await tv$(() => AE.game.hunt(true));
    ok('Let loose, BUDDY leaves its charger and turns up in somebody\'s doorway by itself', await waitFor(tv, () => AE.game.B.some(B => B.st === 'peek' || B.st === 'creep'), null, 30000), JSON.stringify(await tv$(() => AE.game.B.map(B => [B.st, +B.x.toFixed(1), +B.z.toFixed(1)]))));
    await tv$(() => AE.game.hunt(false));
    { const d = ph.furnace; await tv$(() => { AE.game.clock = 100; });
      await tv$(i => AE.game.grab(i), d.i);
      ok('Caught: the jump scare, SERVED, and the clocks go back 20 minutes', await waitFor(tv, i => AE.game.SS[i].servedN === 1 && AE.game.views[i].p.classList.contains('scared'), d.i, 3000) && await tv$(() => AE.game.clock < 90), JSON.stringify(await tv$(() => AE.game.clock)));
      ok('...the phone says BUDDY got you, and one big CHUG gets you up', await waitFor(phones[d.p], () => /GOT YOU/.test(document.getElementById('scr').textContent) && /CHUG/.test(document.getElementById('scr').textContent), null, 5000));
      { const sum = () => tv$(i => AE.game.SS[i].served + AE.game.T, d.i); await tv$(i => { AE.game.SS[i].scare = 0; AE.game.SS[i].served = 60; }, d.i); await tv.waitForTimeout(200); const was = await sum(); let got = false; // (time alone leaves this sum where it is)
        for (let a = 0; a < 4 && !got; a++) { await holdB(phones[d.p], 0, 70 + a); got = await waitFor(tv, ([i, w]) => AE.game.SS[i].served + AE.game.T < w - 0.3, [d.i, was], 2500); }
        ok('...a CHUG takes time off', got, JSON.stringify([was, await sum()])); await tv$(i => { AE.game.SS[i].served = 0.1; }, d.i); }
      ok('...and a moment later the job is back on the phone', await waitFor(phones[d.p], () => /VENT/.test(document.getElementById('scr').textContent) && /LIGHT/.test(document.getElementById('scr').textContent), null, 10000));
      await tv.waitForTimeout(300); await tv.screenshot({ path: 'tests/out/tv-basement.png' });
      ok('Nine views draw in under 150 draw calls', (await draws()) < 150, await draws());
      await tv$(() => { AE.game.clock = 359.9; });
      ok('6 AM: the door upstairs opens (bnights=1), and the drinks card opens', await waitFor(tv, () => AE.state === 'drinks' && !!AE.card, null, 20000));
      { const r = await tv$(() => AE.card.rows.map(r => [r.take, r.give, !!r.win]));
        ok('The one BUDDY served drinks; the hardest worker hands out 2', r[d.p][0] >= 1 && r.some(x => x[1] >= 2) && r.some(x => x[2]), JSON.stringify(r)); } } }
  ok('The basement HUD is gone after HEY BUDDY', await tv$(() => !document.querySelector('.bd-panels')));
  }
  // ================= NIGHT SHIFT =================
  if (section('nightshift')) {
  await tally();
  await play('nightshift');
  ok('NIGHT SHIFT starts: seven on the night shift, the clock at 1 AM', await waitFor(tv, () => AE.state === 'game' && AE.game.def.id === 'nightshift' && AE.game.F.length === 7 && AE.game.phase === 'shift' && /^1:/.test(document.querySelector('.hud-nightshift .ns-clock b').textContent), null, 20000));
  ok('Every phone gets a stick, a USE button and KICK OUT', (await Promise.all(phones.map(p => waitFor(p, () => /KICK OUT/.test(document.querySelector('.bigb[data-i="1"]')?.textContent || '') && !!document.querySelector('.bigb[data-i="0"]'), null, 8000)))).every(Boolean));
  { const nsTry = async (setup, ph, i, id, check, arg) => { for (let k = 0; k < 3; k++) { if (setup) await tv$(setup); await holdB(ph, i, id + k); if (await waitFor(tv, check, arg, 3000)) return true; } return false; };
    await tv$(() => AE.game.spawn({ at: 'slot', slot: 0, want: ['coffee'], look: 1 }));
    ok('The sign over what they want lights up, and the phones say so too', await waitFor(tv, () => AE.game.signs().coffee === 1 && AE.game.signs().smokes === 0, null, 6000) && await waitFor(phones[6], () => /WANTED: COFFEE/.test(document.body.textContent), null, 10000));
    ok('A customer at the counter shows what they want, and what they pay with', await waitFor(tv, () => [...document.querySelectorAll('.hud-nightshift .ns-bub.on')].some(b => /COFFEE/.test(b.textContent) && /PAYS WITH/.test(b.textContent)), null, 6000));
    ok('USE at the coffee machine pours a coffee', await nsTry(() => { const G = AE.game; G.place(0, G.ST.coffee.x, G.ST.coffee.z); }, phones[0], 0, 90, () => AE.game.F[0].hold === 'coffee'));
    ok('Handing it over across the counter serves them, and the review goes up', await nsTry(() => { const G = AE.game; G.place(0, G.SLOTS[0].x, 4.1); }, phones[0], 0, 93, () => AE.game.served === 1 && AE.game.stars > 3));
    ok('Gas on a pump: RING UP at the register', await nsTry(() => { const G = AE.game; if (!G.C.some(c => c.want[0] === 'gas' && c.st === 'wait')) G.spawn({ at: 'slot', slot: 1, want: ['gas'], look: 5 }); G.place(1, G.ST.reg.x, G.ST.reg.z); }, phones[1], 0, 96, () => AE.game.served === 2));
    await tv$(() => AE.game.spawn({ mimic: true, at: 'slot', slot: 2, want: ['smokes'], tells: ['cat', 'pay'], look: 0 }));
    ok('Something that is not human at the counter: the cat hisses at it', await waitFor(tv, () => !!AE.game.cat.at && /HISSING/.test(document.querySelector('.hud-nightshift .ns-cat b').textContent), null, 6000));
    ok('...and it pays with something wrong', await tv$(() => /TEETH|LEAVES|ROCK|MOTH|1887|PHOTO|WALLET|FINGERNAIL/.test([...document.querySelectorAll('.hud-nightshift .ns-bub.on')].map(b => b.textContent).join(' '))));
    await tv.screenshot({ path: 'tests/out/tv-nightshift.png' });
    ok('NIGHT SHIFT draws in under 150 draw calls', (await draws()) < 150, await draws());
    await tv$(() => { const G = AE.game; G.place(2, G.ST.cams.x, G.ST.cams.z); });
    ok('Standing at the camera desk turns the security feed on', await waitFor(tv, () => AE.game.cams && !document.querySelector('.hud-nightshift .ns-cam').classList.contains('off'), null, 6000));
    await tv$(() => { const G = AE.game; G.place(3, G.SLOTS[2].x, 4.1); }); await holdOn(phones[3], 1, 100);
    ok('Holding KICK OUT on it: it unfolds out of the person and runs', await waitFor(tv, () => AE.game.caught === 1 && AE.game.F[3].caught === 1, null, 6000));
    await letGo(phones[3], 100);
    ok('...and whoever watches the cameras gets a point for it', await tv$(() => AE.game.F[2].score === 1 && AE.game.F[3].score === 3));
    await tv$(() => { const G = AE.game; G.spawn({ at: 'slot', slot: 3, want: ['ice'], look: 3 }); G.place(4, G.SLOTS[3].x, 4.1); });
    { const s0 = await tv$(() => AE.game.stars); await holdOn(phones[4], 1, 101);
      ok('Throwing out a real person: they storm off and the review drops', await waitFor(tv, s => AE.game.wrong === 1 && AE.game.stars < s, s0, 6000));
      await tv$(() => { AE.game.__T = AE.game.T; AE.game.spawn({ at: 'slot', slot: 3, want: ['key'], look: 8 }); AE.game.place(4, AE.game.SLOTS[3].x, 4.1); });
      ok('A thumb left on KICK OUT does not throw out the next customer as well', await waitFor(tv, () => AE.game.T > AE.game.__T + 1.6, null, 20000) && await tv$(() => AE.game.wrong === 1 && AE.game.C.some(c => c.look === 'BATHROBE' && c.st === 'wait')));
      await letGo(phones[4], 101); }
    { // one that hunts, with a real customer standing nearer: KICK OUT is about the one that hunts
      await tv$(() => { const G = AE.game, r = G.C.find(c => c.look === 'BATHROBE'), m = G.spawn({ mimic: true, at: 'slot', slot: 2, want: ['ice'], tells: ['shadow'], look: 2 }); G.place(4, r.x + 0.2, 4.1); G.__c = G.caught; G.hunt(m, 4); });
      await holdOn(phones[4], 1, 108);
      ok('With one hunting, KICK OUT fights it off, not the customer standing nearer', await waitFor(tv, () => AE.game.caught === AE.game.__c + 1 && AE.game.hunting === 0, null, 8000) && await tv$(() => AE.game.wrong === 1));
      ok('...and the TV says what gave it away', await waitFor(tv, () => /NOT HUMAN/.test(document.querySelector('.ns-tell').textContent), null, 3000));
      await letGo(phones[4], 108); }
    ok('Nobody can run out of the picture', await tv$(() => { const G = AE.game; G.place(4, 0, -20); return true; }) && await waitFor(tv, () => AE.game.F[4].z >= -12.61, null, 4000));
    ok('Four orders at once: no ticket covers another', await tv$(async () => { const G = AE.game; for (let i = 0; i < 4; i++) if (!G.C.some(c => c.slot === i && c.st === 'wait')) G.spawn({ at: 'slot', slot: i, want: [['coffee', 'ice'], ['key'], ['hotdog', 'smokes'], ['lotto']][i], look: i }); return true; }) && await waitFor(tv, () => { const r = [...document.querySelectorAll('.ns-bub.on')].filter(e => +getComputedStyle(e).opacity > 0.99).map(e => e.getBoundingClientRect()); return r.length >= 4 && r.every((a, i) => r.every((b, j) => i === j || a.right <= b.left + 1 || b.right <= a.left + 1 || a.bottom <= b.top + 1 || b.bottom <= a.top + 1)); }, null, 8000), await tv$(() => JSON.stringify([...document.querySelectorAll('.ns-bub.on')].map(e => { const r = e.getBoundingClientRect(); return [r.left | 0, r.top | 0, r.right | 0, r.bottom | 0]; }))));
    await tv$(() => { for (const c of AE.game.C) if (c.st === 'wait') c.patience = 1e6; for (const c of [...AE.game.C]) if (c.st === 'wait' && !c.mimic) AE.game.send(c); });
    await waitFor(tv, () => !AE.game.C.some(c => c.slot === 0), null, 8000);
    await tv$(() => { const G = AE.game, m = G.spawn({ mimic: true, at: 'slot', slot: 0, want: ['hotdog'], tells: ['shadow'], look: 6 }); G.place(5, G.SLOTS[0].x + 1.2, 0.4); G.hunt(m, 5); });
    ok('When one hunts the lights die, and it drags someone into the fog', await waitFor(tv, () => !!AE.game.F[5].taken && AE.game.power < 0.6, null, 8000));
    ok('...whose phone turns into BANG ON THE GLASS', await waitFor(phones[5], () => /BANG/.test(document.getElementById('scr').textContent), null, 8000));
    await waitFor(tv, () => AE.game.F[5].taken && AE.game.F[5].taken.st === 'fog', null, 12000);
    for (let k = 0; k < 3; k++) { await tapB(phones[5], 0, 102 + k); await waitFor(tv, n => !AE.game.F[5].taken || AE.game.F[5].taken.bangs >= n, k + 1, 4000); }
    ok('Mashing BANG brings them back inside', await waitFor(tv, () => !AE.game.F[5].taken, null, 6000));
    await tv$(() => { const G = AE.game; G.cut(); G.place(6, G.ST.breaker.x, G.ST.breaker.z); });
    ok('A power cut: the POWER\'S OUT sign', await waitFor(tv, () => AE.game.outage && document.querySelector('.hud-nightshift .ns-power').classList.contains('on'), null, 4000));
    await holdOn(phones[6], 0, 106);
    ok('Holding USE on the breaker outside brings the lights back', await waitFor(tv, () => !AE.game.outage && AE.game.F[6].score >= 1, null, 8000));
    await letGo(phones[6], 106);
    await tv$(() => { const G = AE.game; G.spawn({ doppel: G.F[2].seat, at: 'door' }); });
    ok('Something wearing a crew member\'s face walks in and goes behind the counter', await waitFor(tv, () => AE.game.C.some(c => c.doppel && c.st === 'wait' && c.z > 3.4), null, 20000),
      JSON.stringify(await tv$(() => [AE.game.phase, +AE.game.T.toFixed(1), AE.game.C.filter(c => c.doppel).map(c => [c.st, c.next, +c.x.toFixed(2), +c.z.toFixed(2), c.path.length, c.gone, +c.t.toFixed(1)])])));
    await tv$(() => { const d = AE.game.C.find(c => c.doppel), r = window.__dopTag = { map: false, mat: false }; d.tag.material.map.addEventListener('dispose', () => { r.map = true; }); d.tag.material.addEventListener('dispose', () => { r.mat = true; }); });
    await tv$(() => { const G = AE.game, d = G.C.find(c => c.doppel); G.place(2, d.x + 1.1, d.z); }); await holdOn(phones[2], 1, 107);
    ok('KICK OUT on the copy: it was not them', await waitFor(tv, () => AE.game.caught === 3 && AE.game.F[2].caught === 1, null, 6000));
    await letGo(phones[2], 107);
    ok('A coffee poured just before 6 AM...', await nsTry(() => { const G = AE.game; G.place(1, G.ST.coffee.x, G.ST.coffee.z); }, phones[1], 0, 110, () => AE.game.F[1].hold === 'coffee'));
    await tv$(() => { const r = window.__held = { n: 0, freed: 0 }; AE.game.F[1].held.traverse(o => { if (o.isMesh) { r.n++; o.geometry.addEventListener('dispose', () => { r.freed++; }); } }); }); }
  await tv$(() => { AE.game.spawn({ look: 4, car: true }); AE.game.end(); });
  ok('6 AM: the shift ends and the drinks card opens', await waitFor(tv, () => AE.state === 'drinks' && !!AE.card, null, 20000));
  ok('...and the cup still in hand is freed with the game (it stayed on the graphics card)', await tv$(() => window.__held.n > 0 && window.__held.freed === window.__held.n), await tv$(() => JSON.stringify(window.__held)));
  ok('The copy\'s name tag is freed once it is gone (it stayed on the graphics card, one a copy)', await tv$(() => window.__dopTag.map && window.__dopTag.mat), await tv$(() => JSON.stringify(window.__dopTag)));
  { const r = await tv$(() => AE.card.rows.map(r => [r.take, r.give, !!r.win])); ok('The wrong throw-out drinks 1, the taken drinks 2, the best spotter hands out 2', r.length === 7 && r[4][0] >= 1 && r[5][0] >= 2 && r[2][2] && !r[3][2] && r.every(x => x[2] ? x[1] === 2 : x[1] === 0), JSON.stringify(r)); }
  await waitFor(tv, () => AE.card.phase === 'tally', null, 12000);
  }
  // ================= SUBMARINE =================
  if (section('sub')) {
  await tally();
  await play('sub');
  ok('SUBMARINE starts: seven crew loafing on the deck of the RUSTBUCKET', await waitFor(tv, () => AE.state === 'game' && AE.game.def.id === 'sub' && AE.game.sc === 'dive' && AE.game.C.length === 7, null, 25000));
  ok('The klaxon: every phone gets a stick and a HATCH button', (await Promise.all(phones.map(p => waitFor(p, () => !!document.getElementById('zl') && /HATCH|DIVE IN/.test(document.querySelector('.bigb')?.textContent || ''), null, 10000)))).every(Boolean));
  { const sbTry = async (setup, ph, i, id, check, arg, hold = 0) => { for (let k = 0; k < 4; k++) { await tv$(setup); if (hold) { const b = ph.locator(`.bigb[data-i="${i}"]`); await b.dispatchEvent('pointerdown', { pointerId: id + k, pointerType: 'touch', bubbles: true }); await ph.waitForTimeout(hold); await ph.evaluate(id => dispatchEvent(new PointerEvent('pointerup', { pointerId: id, pointerType: 'touch', bubbles: true })), id + k); } else await tapB(ph, i, id + k); if (await waitFor(tv, check, arg, 3000)) return true; } return false; };
    ok('DIVE IN! at a hatch drops you below decks', await sbTry(() => { const G = AE.game, c = G.C[0]; if (c.st === 'deck') { c.x = G.HATCH[0]; c.z = 0; c.vx = c.vz = 0; G.S.q[0] = 0; } }, phones[0], 0, 90, () => AE.game.C[0].s.dove === 1));
    ok('...and that phone says it is below decks', await waitFor(phones[0], () => /BELOW DECKS/.test(document.getElementById('scr').textContent), null, 6000));
    await tv$(() => AE.game.goto('quiet'));
    ok('Silent running: every phone gets CATCH!', (await Promise.all(phones.map(p => waitFor(p, () => /CATCH/.test(document.querySelector('.bigb')?.textContent || ''), null, 8000)))).every(Boolean));
    ok('Stand on the ring and CATCH! the pan before it hits the floor', await sbTry(() => { const G = AE.game, d = G.S.drops[0], c = G.C[1]; if (d) { c.x = d.x; c.z = d.z; c.vx = c.vz = 0; d.t = 0; } }, phones[1], 0, 94, () => AE.game.C[1].s.catches > 0));
    await tv$(() => AE.game.goto('charges'));
    await waitFor(tv, () => AE.game.S.leaks.length > 0, null, 8000);
    ok('Depth charges: HOLD PATCH! by a leak welds it shut', await sbTry(() => { const G = AE.game, l = G.S.leaks[0], c = G.C[2]; G.S.boomT = 99; if (l) { l.big = false; c.x = l.x; c.z = -0.5; c.vx = c.vz = 0; c.stun = 0; } }, phones[2], 0, 98, () => AE.game.C[2].s.patched > 0, null, 1100));
    await tv$(() => AE.game.goto('duel'));
    ok('Torpedo duel: every phone steers and gets FIRE!', (await Promise.all(phones.map(p => waitFor(p, () => !!document.getElementById('zl') && /FIRE/.test(document.querySelector('.bigb')?.textContent || ''), null, 8000)))).every(Boolean));
    ok('FIRE! sends a torpedo from your own tube', await sbTry(() => { }, phones[3], 0, 102, () => AE.game.TP.some(t => !t.foe) || AE.game.C[3].k.cd > 0));
    { const za = await phones[4].locator('#zl').boundingBox(), ax = za.x + za.width / 2, ay = za.y + za.height / 2;
      await phones[4].mouse.move(ax, ay); await phones[4].mouse.down(); await phones[4].mouse.move(ax + 60, ay, { steps: 4 });
      ok('One stick pushing right moves the whole boat right (the average of those who push)', await waitFor(tv, () => AE.game.S.sx > 0.6, null, 8000), await tv$(() => AE.game.S.sx)); await phones[4].mouse.up(); }
    { const hp = await tv$(() => { const G = AE.game, S = G.S, c = G.C[3]; G.TP.push({ x: S.gx, y: S.gy, z: S.gz + 0.6, vz: -36, by: c, col: c.col, life: 2, big: false, bt: 0 }); return S.hp; }); // (a torpedo put right in front of the goose)
      ok("A torpedo that finds the goose takes its share off the bar over it (the bar stood full to the end)", await waitFor(tv, h => { const S = AE.game.S; return S.hp < h && document.querySelector('.hud-sub .hpb .bar b').style.transform === `scaleX(${(S.hp / S.hp0).toFixed(3)})`; }, hp, 6000), JSON.stringify(await tv$(() => [AE.game.S.hp, AE.game.S.hp0, document.querySelector('.hud-sub .hpb .bar b').style.transform]))); }
    await tv.screenshot({ path: 'tests/out/tv-sub-duel.png' });
    ok('SUBMARINE (outside) draws in under 150 draw calls', (await draws()) < 150, await draws());
    await tv$(() => AE.game.goto('flood'));
    // the sea held still, everybody at the first door: it is rusted shut, and hands on the button crank it open
    await tv$(() => { const G = AE.game; G.S.v = 0; G.C.forEach((c, k) => { c.x = G.BULK[0] - 1.8 - k * 0.3; c.z = 0.2; c.vx = c.vz = 0; }); G.C[3].x = G.BULK[0] - 0.7; });
    ok('Flooding: at a shut door the button says CRANK IT!', await waitFor(phones[3], () => /CRANK IT/.test(document.querySelector('.bigb')?.textContent || ''), null, 6000));
    for (let k = 0; k < 8 && (await tv$(() => AE.game.S.ds[0])) === 'shut'; k++) { const n0 = await tv$(() => AE.game.S.crankN[0]); await tapB(phones[3], 0, 100 + k); await waitFor(tv, n => AE.game.S.ds[0] !== 'shut' || AE.game.S.crankN[0] > n, n0, 3000); }
    ok('...and mashing it opens the door', await waitFor(tv, () => AE.game.S.ds[0] === 'open' && AE.game.DOOR[0].k === 0, null, 4000), await tv$(() => [AE.game.S.ds[0], AE.game.S.crankN[0]]));
    await tv$(() => { const G = AE.game; G.S.ds[1] = 'open'; G.DOOR[1].k = 0; G.C.forEach((c, k) => { c.x = G.BULK[1] + 1.6 + k * 0.4; c.z = 0.2; c.vx = c.vz = 0; }); G.C[4].x = G.BULK[1] + 0.7; });
    ok('Past an open door with everyone through, the button says SEAL IT!', await waitFor(phones[4], () => /SEAL IT/.test(document.querySelector('.bigb')?.textContent || ''), null, 6000));
    for (let k = 0; k < 6 && (await tv$(() => AE.game.S.ds[1])) !== 'sealed'; k++) { const n0 = await tv$(() => AE.game.S.sealN[1]); await tapB(phones[4], 0, 110 + k); await waitFor(tv, n => AE.game.S.sealN[1] > n, n0, 3000); }
    ok('...and mashing it shuts the door on the sea', await waitFor(tv, () => AE.game.S.ds[1] === 'sealed' && AE.game.DOOR[1].k >= 1 && AE.game.C[4].s.sealed > 0, null, 4000), await tv$(() => [AE.game.DOOR[1].k, AE.game.S.sealN[1]]));
    await tv$(() => AE.game.goto('crush'));
    const gaugeUp = await waitFor(tv, () => document.querySelector('.hud-sub .gauge').classList.contains('on'), null, 6000); // the HUD catches up on the TV's next frame
    ok('Crush depth: every phone gets BLOW! and the depth gauge is up', gaugeUp && (await Promise.all(phones.map(p => waitFor(p, () => /BLOW/.test(document.querySelector('.bigb')?.textContent || ''), null, 8000)))).every(Boolean));
    { let got = false; for (let k = 0; k < 8 && !got; k++) {
        await tv$(() => { const G = AE.game, c = G.C[5], v = G.VALVES[2]; c.x = v.x; c.z = -0.5; c.vx = c.vz = 0; c.stun = 0; G.S.depth = 330; });
        await waitFor(tv, () => AE.game.greenIn(0.15), null, 6000); await tapB(phones[5], 0, 120 + k); // (the green moves: the game says when there is time left in it)
        got = await waitFor(tv, () => AE.game.C[5].s.blows > 0, null, 1500); }
      ok('BLOW! on the green at a red wheel lifts the boat', got, await tv$(() => [AE.game.C[5].s.blows, AE.game.C[5].s.wrong])); }
    await tv.screenshot({ path: 'tests/out/tv-sub-crush.png' });
    ok('SUBMARINE (inside) draws in under 150 draw calls', (await draws()) < 150, await draws());
    await tv$(() => AE.game.goto('dark'));
    { await waitFor(phones[6], () => /LIGHT/.test(document.querySelector('.bigb')?.textContent || ''), null, 8000);
      const za = await phones[6].locator('#zl').boundingBox(), ax = za.x + za.width / 2, ay = za.y + za.height / 2, h0 = await tv$(() => AE.game.C[6].hx);
      await phones[6].mouse.move(ax, ay); await phones[6].mouse.down(); await phones[6].mouse.move(ax + 60, ay, { steps: 4 });
      ok('Lights out: your stick moves your flashlight', await waitFor(tv, h => AE.game.C[6].hx > h + 40, h0, 6000)); await phones[6].mouse.up(); }
    await tv$(() => AE.game.goto('board'));
    ok('Boarded: every phone gets PUNCH!', (await Promise.all(phones.map(p => waitFor(p, () => /PUNCH/.test(document.querySelector('.bigb')?.textContent || ''), null, 8000)))).every(Boolean));
    await tv$(() => AE.game.goto('kraken'));
    ok('The kraken: a boss bar and every phone gets FIRE!', (await Promise.all(phones.map(p => waitFor(p, () => /FIRE/.test(document.querySelector('.bigb')?.textContent || ''), null, 8000)))).every(Boolean) && await tv$(() => document.querySelector('.hud-sub .hpb').classList.contains('on')));
    await tv$(() => { AE.game.S.hp = 0; });
    ok('Her health gone, she pulls the boat in, and every phone gets FIRE NOW!', await waitFor(tv, () => AE.game.S.fin && AE.game.S.fin.ph === 'now', null, 8000) && await tv$(() => { AE.game.S.fin.t = -20; return true; }) && (await Promise.all(phones.map(p => waitFor(p, () => /FIRE NOW/.test(document.querySelector('.bigb')?.textContent || ''), null, 6000)))).every(Boolean));
    await Promise.all(phones.map((p, i) => tapB(p, 0, 130 + i)));
    ok('All tubes at once: the kraken goes down', await waitFor(tv, () => AE.game.S.fin && AE.game.S.fin.ph !== 'now' && AE.game.S.fin.win, null, 8000), await tv$(() => AE.game.S.fin && AE.game.S.fin.got.size)); }
  await tv$(() => AE.game.goto('surface'));
  ok('Surface: every phone gets three sequel titles to pick from', await waitFor(tv, () => AE.game.S.ph === 'sequel', null, 30000) && (await Promise.all(phones.map(p => waitFor(p, () => document.querySelectorAll('.opts button').length === 3, null, 8000)))).every(Boolean));
  for (const p of phones) await p.locator('.opts button').first().click({ timeout: 8000 });
  ok('The sequel gets a title, then the Skipper asks who to blame: every phone points at somebody', await waitFor(tv, () => !!AE.game.sequel && AE.game.S.ph === 'blame', null, 20000) && (await Promise.all(phones.map(p => waitFor(p, () => document.querySelectorAll('.opts button').length === 6, null, 10000)))).every(Boolean));
  for (const p of phones) await p.locator('.opts button').first().click({ timeout: 8000 });
  ok('The movie poster, then the drinks card', await waitFor(tv, () => AE.state === 'drinks' && !!AE.card, null, 40000));
  { const r = await tv$(() => AE.card.rows.map(r => [r.take, r.give, !!r.win])); ok("The Skipper's pick drinks (six pointed at ANNA); one MVP hands out 3", r.length === 7 && r[0][0] >= 1 && r.filter(x => x[1] === 3).length === 1 && r.every(x => x[0] <= 4), JSON.stringify(r)); }
  }
  // ================= MOON HEIST =================
  if (section('moonheist')) {
  await tally();
  await play('moonheist');
  ok('MOON HEIST starts by the pool: seven crooks, seven different jobs', await waitFor(tv, () => AE.state === 'game' && AE.game.def.id === 'moonheist' && AE.game.sc === 'pitch' && AE.game.C.length === 7 && new Set(AE.game.C.map(c => c.role)).size === 7, null, 20000));
  // a scene's card waits for READY on every phone (in a test 0.6 s at most, unless readMax says otherwise)
  await tv$(() => { AE.game.readMax = 600; AE.game.goto('pitch'); });
  ok('The plan is on a card, and each phone tells its crook which job they have', await tv$(() => document.querySelector('.hud-moonheist .card').classList.contains('on')) && (await Promise.all(phones.map(p => waitFor(p, () => /YOU ARE THE/.test(document.getElementById('scr').textContent) && !!document.querySelector('.opts button'), null, 15000)))).every(Boolean));
  { const t0 = await tv$(() => AE.game.card.t); await waitFor(tv, t => AE.game.card && AE.game.card.t > t + 1.5, t0, 20000);
    for (const p of phones.slice(0, 3)) await tapOpt(p, '_rdy');
    ok('The card waits: three of seven are ready and nothing has started', await waitFor(tv, () => AE.game.card && AE.game.card.ready.size === 3 && document.querySelectorAll('.hud-moonheist .rdy .on').length === 3, null, 8000) && await tv$(() => AE.game.st === 0), await tv$(() => [AE.game.st, AE.game.card && AE.game.card.ready.size].join()));
    for (const p of phones.slice(3)) await tapOpt(p, '_rdy');
    ok('...and goes once everyone has pressed READY', await waitFor(tv, () => !AE.game.card && !document.querySelector('.hud-moonheist .card').classList.contains('on'), null, 8000)); }
  await tv$(() => { AE.game.readMax = 0.6; });
  ok('Then every phone gets three crew names to pick from', (await Promise.all(phones.map(p => waitFor(p, () => document.querySelectorAll('.opts button').length === 3, null, 12000)))).every(Boolean));
  for (const p of phones) await p.locator('.opts button').first().click({ timeout: 8000 }).catch(() => { });
  ok('The crew gets a name, and the water-heater rocket is next (scene 2)', await waitFor(tv, () => AE.game.sc === 'launch' && AE.game.crew !== 'THE CREW', null, 25000), await tv$(() => AE.game.crew));
  const MP = await tv$(() => AE.game.who('pilot')), MH = await tv$(() => AE.game.who('hacker')), MR = await tv$(() => AE.game.who('roller')), MB = await tv$(() => AE.game.who('bagman'));
  const MX = [0, 1, 2, 3, 4, 5, 6].find(i => i !== MP && i !== MR);
  const mhBtn = (p, re, i = 0) => waitFor(p, ([src, k]) => new RegExp(src).test(document.querySelector(`.bigb[data-i="${k}"]`)?.textContent || ''), [re, i], 10000);
  const mhPush = async (p, dx, fn, arg) => { const za = await p.locator('#zl').boundingBox(), ax = za.x + za.width / 2, ay = za.y + za.height / 2; await p.mouse.move(ax, ay); await p.mouse.down(); await p.mouse.move(ax + dx, ay, { steps: 4 }); const r = await waitFor(tv, fn, arg, 8000); await p.mouse.up(); return r; };
  ok('LIFTOFF: the pilot steers, everyone else has one button, BURN', await waitFor(phones[MP], () => !!document.getElementById('zl') && /HONK/.test(document.querySelector('.bigb')?.textContent || ''), null, 10000) && await mhBtn(phones[MX], 'BURN'));
  await waitFor(tv, () => AE.game.S.ph === 'fly', null, 12000);
  { const b = phones[MX].locator('.bigb[data-i="0"]'); await b.dispatchEvent('pointerdown', { pointerId: 90, pointerType: 'touch', bubbles: true });
    ok('Holding BURN lights that crook\'s burner', await waitFor(tv, i => AE.game.C[i].I.d0, MX, 6000));
    await b.dispatchEvent('pointerup', { pointerId: 90, pointerType: 'touch', bubbles: true });
    ok('...and the pilot\'s stick moves the rocket', await mhPush(phones[MP], 70, () => AE.game.S.rvx > 1)); }
  await tv$(() => AE.game.goto('landing'));
  ok('TOUCHDOWN: BURN again, now to slow down', await mhBtn(phones[MX], 'BURN') && await waitFor(tv, () => !AE.game.card, null, 8000));
  { for (let i = 0; i < 7; i++) if (i !== MP) await phones[i].locator('.bigb[data-i="0"]').dispatchEvent('pointerdown', { pointerId: 91, pointerType: 'touch', bubbles: true });
    ok('...the whole crew on BURN and the lander nearly hangs still', await waitFor(tv, () => !AE.game.S.landed && AE.game.S.vy > -0.9, null, 9000), await tv$(() => AE.game.S.vy));
    for (let i = 0; i < 7; i++) if (i !== MP) await phones[i].locator('.bigb[data-i="0"]').dispatchEvent('pointerup', { pointerId: 91, pointerType: 'touch', bubbles: true }).catch(() => { }); }
  await tv$(() => AE.game.goto('casino'));
  ok('SNEAK IN: everyone gets ACT CASUAL, the high roller also gets DISTRACT', await mhBtn(phones[MX], 'ACT CASUAL') && await mhBtn(phones[MR], 'DISTRACT', 1));
  await waitFor(tv, () => !AE.game.card, null, 8000); await tapB(phones[MR], 1, 92);
  ok('...and DISTRACT pulls the robots away', await waitFor(tv, () => AE.game.S.looks > AE.game.st, null, 6000));
  { const t0 = await tv$(() => AE.game.take); await tv$(i => { const c = AE.game.C[i]; c.x = 10.6; c.z = -7.3; }, 0);
    ok('Reaching the STAFF DOOR gets you in', await waitFor(tv, t => AE.game.C[0].st === 'in' && AE.game.take > t, t0, 6000)); }
  await tv$(() => AE.game.goto('vault'));
  ok('THE VAULT: the hacker gets GRAVITY OFF', await mhBtn(phones[MH], 'GRAVITY OFF')); await waitFor(tv, () => !AE.game.card, null, 8000);
  await tapB(phones[MH], 0, 94);
  ok('...and everything floats: every phone gets a stick and THROW', await waitFor(tv, () => AE.game.S.ph === 'float', null, 8000) && await mhBtn(phones[MB], 'THROW'));
  { const touch = () => tv$(i => { const G = AE.game, c = G.C[i], it = G.S.items.find(t => !t.gone && !t.by && !t.th); c.x = it.x; c.y = it.y - 0.9; c.z = it.z; c.vx = c.vy = 0; }, MB);
    let got = false; for (let k = 0; k < 4 && !got; k++) { await touch(); got = await waitFor(tv, i => AE.game.C[i].carry.length > 0, MB, 2500); }
    ok('...touching the money picks it up', got);
    const t0 = await tv$(() => AE.game.take); await tapB(phones[MB], 0, 97);
    ok('...and THROW sends it into the bag: the take goes up', await waitFor(tv, t => AE.game.take > t, t0, 8000)); }
  await tv$(() => AE.game.goto('diamond'));
  ok('THE MOON DIAMOND, step 1: everybody gets CUT', (await Promise.all(phones.map(p => mhBtn(p, 'CUT')))).every(Boolean)); await waitFor(tv, () => !AE.game.card, null, 8000);
  { for (const p of phones) await p.locator('.bigb[data-i="0"]').dispatchEvent('pointerdown', { pointerId: 98, pointerType: 'touch', bubbles: true });
    ok('Holding CUT heats the laser and cuts the glass', await waitFor(tv, () => AE.game.S.cut > 0, null, 8000), await tv$(() => [AE.game.S.u, AE.game.S.cut].join()));
    for (const p of phones) await p.locator('.bigb[data-i="0"]').dispatchEvent('pointerup', { pointerId: 98, pointerType: 'touch', bubbles: true }).catch(() => { }); }
  await tv.screenshot({ path: 'tests/out/tv-moonheist.png' });
  ok('MOON HEIST draws in under 150 draw calls', (await draws()) < 150, await draws());
  await tv$(() => { AE.game.S.cut = 2; AE.game.S.u = 0.6; });
  ok('Step 2: one phone at a time gets TAP! for its lock, the rest see whose turn it is', await waitFor(tv, () => AE.game.S.ph === 'lock', null, 8000) && await mhBtn(phones[MH], 'TAP') && await waitFor(phones[MP], () => /TURN/.test(document.getElementById('scr').textContent), null, 8000));
  await tv$(() => { AE.game.S.spd = [0, 0, 0]; AE.game.S.ang[0] = Math.PI / 2 + 0.35; }); await waitFor(tv, () => AE.game.S.pt > 0.8, null, 8000); await tapB(phones[MH], 0, 99);
  ok('...a tap with the gap at the top opens it, and the next crook is up', await waitFor(tv, () => AE.game.S.ring === 1, null, 8000));
  await tv$(() => { AE.game.S.ring = 2; AE.game.S.pt = 99; });
  ok('Step 3: everybody gets LIFT!', (await Promise.all(phones.map(p => mhBtn(p, 'LIFT')))).every(Boolean));
  await tv$(() => { AE.game.S.lift = 0.99; }); await tapB(phones[2], 0, 100);
  ok('...and the diamond is ours', await waitFor(tv, () => AE.game.diamond, null, 16000));
  await tv$(() => AE.game.goto('buggy'));
  ok('GETAWAY: the pilot drives, everyone else gets a stick and THROW', await waitFor(phones[MP], () => /HONK/.test(document.querySelector('.bigb')?.textContent || ''), null, 10000) && await mhBtn(phones[MX], 'THROW')); await waitFor(tv, () => !AE.game.card, null, 8000);
  ok('...the pilot\'s stick steers the buggy', await mhPush(phones[MP], 70, () => AE.game.S.vx > 1));
  { const h0 = await tv$(i => AE.game.C[i].hx, MX); ok('...and the others\' sticks move their crosshairs', await mhPush(phones[MX], 70, ([i, h]) => AE.game.C[i].hx > h + 40, [MX, h0])); }
  await tv$(() => AE.game.goto('pods')); await mhBtn(phones[2], 'DASH'); await waitFor(tv, () => !AE.game.card, null, 8000);
  { const x0 = await tv$(() => AE.game.C[2].x); ok('FLY HOME: everybody flies their own pod', await mhPush(phones[2], 70, x => AE.game.C[2].x > x + 0.8, x0)); }
  await tv$(() => AE.game.goto('chute'));
  ok('SPLASHDOWN: every phone has one button, PULL', (await Promise.all(phones.map(p => mhBtn(p, 'PULL')))).every(Boolean)); await waitFor(tv, () => !AE.game.card, null, 8000);
  await tapB(phones[3], 0, 101);
  ok('...and PULL opens that parachute', await waitFor(tv, () => AE.game.C[3].k.pull >= 0, null, 6000));
  await tv$(() => AE.game.goto('split'));
  ok('THE SPLIT: the phones turn into a vote on who talked', await waitFor(tv, () => AE.game.S.ph === 'rat', null, 20000) && (await Promise.all(phones.map(p => waitFor(p, () => document.querySelectorAll('.opts button').length === 6, null, 8000)))).every(Boolean));
  for (let i = 0; i < 7; i++) await tapOpt(phones[i], i === 0 ? 'v1' : 'v0').catch(() => { });
  ok('The rat drinks, THE DAILY ORBIT comes out, then the drinks card', await waitFor(tv, () => !!document.querySelector('.hud-moonheist .np h1'), null, 25000) && await waitFor(tv, () => AE.state === 'drinks' && !!AE.card, null, 25000));
  { const r = await tv$(() => AE.card.rows.map(r => [r.take, r.give, r.note])); ok('Six pointed at the first crook: the rat drinks', r[0][0] >= 1 && /rat/i.test(r[0][2]) && r.filter(x => x[1] === 3).length <= 1, JSON.stringify(r)); }
  }
  // ================= INSIDE GRAMPA =================
  if (section('grampa')) {
  const grDown = async (ph, i, id) => { await ph.locator(`.bigb[data-i="${i}"]`).dispatchEvent('pointerdown', { pointerId: id, pointerType: 'touch', bubbles: true }); };
  const grUp = async (ph, id) => { await ph.evaluate(id => dispatchEvent(new PointerEvent('pointerup', { pointerId: id, pointerType: 'touch', bubbles: true })), id); };
  await waitFor(tv, () => AE.card && AE.card.phase === 'tally', null, 12000);
  await play('grampa');
  ok('INSIDE GRAMPA starts in the living room: seven friends, grampa in his chair', await waitFor(tv, () => AE.state === 'game' && AE.game.def.id === 'grampa' && AE.game.F.length === 7 && AE.game.sc === 'shrink' && !!document.querySelector('.hud-grampa .gramp canvas'), null, 20000));
  ok('Every phone gets SHRINK ME', (await Promise.all(phones.map(p => waitFor(p, () => /SHRINK ME/.test(document.getElementById('scr').textContent), null, 8000)))).every(Boolean));
  await tapB(phones[0], 0, 90);
  ok('Tapping SHRINK ME zaps that friend with the shrink ray', await waitFor(tv, () => AE.game.F[0].shrunk, null, 6000));
  ok('...and the phone says you are in the pill', await waitFor(phones[0], () => /Shrunk/.test(document.getElementById('scr').textContent), null, 6000));
  for (let i = 1; i < 7; i++) { // the ray also zaps whoever is still big after a few seconds: on a fast machine a button can be gone before its tap
    if (await tv$(i => AE.game.F[i].shrunk, i)) continue;
    const b = phones[i].locator('.bigb[data-i="0"]'), ev = { pointerId: 90 + i, pointerType: 'touch', bubbles: true };
    try { await b.dispatchEvent('pointerdown', ev, { timeout: 1500 }); await b.dispatchEvent('pointerup', ev, { timeout: 1500 }); } catch { } }
  ok('Everybody shrunk: grampa drinks the pill and the crew is in his throat', await waitFor(tv, () => AE.game.sc === 'throat' && !AE.game.trans, null, 25000));
  await tv$(() => { AE.game.PS.lock = true; }); // (hold the pill still while the checks run)
  { const PL = await tv$(() => AE.game.pilot), G1 = (PL + 1) % 7;
    ok('The pilot\'s phone says BOOST, a gunner\'s says FIRE', await waitFor(phones[PL], () => /BOOST/.test(document.getElementById('scr').textContent), null, 8000) && await waitFor(phones[G1], () => /FIRE/.test(document.getElementById('scr').textContent), null, 8000));
    await tv.screenshot({ path: 'tests/out/tv-grampa-throat.png' });
    ok('INSIDE GRAMPA (the throat) draws in under 150 draw calls', (await draws()) < 150, await draws());
    const za = await phones[PL].locator('#zl').boundingBox(), ax = za.x + za.width / 2, ay = za.y + za.height / 2, x0 = await tv$(() => AE.game.PS.x);
    await phones[PL].mouse.move(ax, ay); await phones[PL].mouse.down(); await phones[PL].mouse.move(ax + 60, ay, { steps: 4 });
    ok('The pilot\'s stick steers the pill', await waitFor(tv, x => AE.game.PS.x > x + 0.4, x0, 6000)); await phones[PL].mouse.up();
    await tv$(g => AE.game.dummy(g), G1); const k0 = await tv$(g => AE.game.F[g].st.kills, G1);
    await grDown(phones[G1], 0, 97);
    ok('Holding FIRE lasers what is in your sights', await waitFor(tv, ([g, k]) => AE.game.dummyDead() && AE.game.F[g].st.kills > k, [G1, k0], 6000)); await grUp(phones[G1], 97);
    // he coughs: everybody HOLD ON (thumbs already down when it comes, so the check doesn't race a short event)
    for (let i = 0; i < 7; i++) await grDown(phones[i], 0, 100 + i);
    await tv.waitForTimeout(300); await tv$(() => { AE.game.cough(); if (AE.game.ev) AE.game.ev.t = 4; });
    ok('He coughs: every phone says HOLD ON', (await Promise.all(phones.map(p => waitFor(p, () => /HOLD ON/.test(document.getElementById('scr').textContent), null, 6000)))).every(Boolean));
    ok('Everybody holding on: nobody gets thrown about', await waitFor(tv, () => !AE.game.ev, null, 10000) && (await tv$(() => AE.game.F.every(f => f.st.thrown === 0))), JSON.stringify(await tv$(() => AE.game.F.map(f => f.st.thrown))));
    for (let i = 0; i < 7; i++) await grUp(phones[i], 100 + i); }
  // the stomach: drill through on the X
  await tv$(() => { AE.game.goto('stomach'); AE.game.skip(); });
  ok('The stomach: at the far wall the pill drills, and every phone says DRILL', await waitFor(tv, () => AE.game.S.phase === 'drill', null, 10000) && (await Promise.all(phones.map(p => waitFor(p, () => /DRILL/.test(document.getElementById('scr').textContent), null, 6000)))).every(Boolean));
  { const g = (await tv$(() => AE.game.pilot) + 2) % 7; await tv$(g => AE.game.aimAt(g, AE.game.S.X), g); const p0 = await tv$(g => AE.game.F[g].st.pts, g);
    await grDown(phones[g], 0, 110);
    ok('A gunner holding DRILL with the sights on the X drills', await waitFor(tv, ([g, p]) => AE.game.F[g].st.pts > p + 0.05 || AE.game.sc !== 'stomach', [g, p0], 6000));
    await grUp(phones[g], 110); }
  // the bloodstream: BOOST, and a flatline on the way
  await tv$(() => AE.game.goto('blood'));
  { const PL = await tv$(() => AE.game.pilot);
    let boosted = false; // (a tap that lands while a slow TV has no picture is not seen, as the phones say PAUSED: tap again)
    for (let k = 0; k < 3 && !boosted; k++) { await waitFor(tv, () => !AE.dark && AE.game.sc === 'blood' && AE.game.PS.cd <= 0, null, 6000); await tapB(phones[PL], 0, 120 + k); boosted = await waitFor(tv, () => AE.game.PS.boost > 0 || AE.game.PS.cd > 0, null, 4000); }
    ok('BOOST on the pilot\'s phone boosts the pill', boosted);
    await tv.screenshot({ path: 'tests/out/tv-grampa-blood.png' });
    ok('INSIDE GRAMPA (the blood) draws in under 150 draw calls', (await draws()) < 150, await draws()); }
  await tv$(() => { AE.game.PS.lock = true; AE.game.flat(); });
  await waitFor(tv, () => AE.game.ev && AE.game.ev.k === 'zap', null, 6000); await tv$(() => { if (AE.game.ev) AE.game.ev.t = 60; }); // (time for a slow TV to count the taps: the event is ended below, once they are in)
  ok('His heart stops: FLATLINE, and every phone says ZAP', await waitFor(tv, () => AE.game.ev && AE.game.ev.k === 'zap' && AE.game.deaths === 1, null, 6000) && (await Promise.all(phones.map(p => waitFor(p, () => /ZAP/.test(document.getElementById('scr').textContent), null, 6000)))).every(Boolean));
  // (Two taps each, and on until the TV has counted them: a slow TV merges taps, and one with no picture counts none.
  // GitHub once played all nine rounds into such a gap: no tap counted, his heart came back at 16 and not a hair over.)
  for (let k = 0; k < 24 && (await tv$(() => !!AE.game.ev && AE.game.ev.presses < 14)); k++) for (let i = 0; i < 7; i++) { await tapB(phones[i], 0, 130 + k * 7 + i); await tv.waitForTimeout(40); }
  const zapped = await tv$(() => { const e = AE.game.ev, n = e ? e.presses : -1; if (e) e.t = Math.min(e.t, 0.3); return n; }); // (its six seconds were game time: GitHub's slowest TV took over 35 s to play them, with the check waiting)
  ok('Mashing ZAP brings him back', await waitFor(tv, () => !AE.game.ev && AE.game.heart > 16 && AE.game.deaths === 1, null, 12000), JSON.stringify(await tv$(() => [AE.game.heart, AE.game.deaths, AE.game.ev && AE.game.ev.presses])) + `, taps counted ${zapped}, the TV without a picture ${await tv$(() => AE.darks)} times`);
  // the clog: crack it, then the pilot RAMs it
  await tv$(() => { AE.game.goto('clog'); AE.game.skip(); });
  ok('The clog: the pill stops at the wall of bacon fat', await waitFor(tv, () => AE.game.S.phase === 'blast', null, 12000));
  await tv$(() => { AE.game.crackAll(); if (AE.game.S.phase === 'ram') AE.game.S.ramT = 8; });
  { const PL = await tv$(() => AE.game.pilot);
    ok('Cracked: the pilot\'s phone says RAM', await waitFor(tv, () => AE.game.S.phase === 'ram', null, 6000) && await waitFor(phones[PL], () => /RAM/.test(document.getElementById('scr').textContent), null, 6000));
    await tapB(phones[PL], 0, 160);
    ok('RAM smashes through', await waitFor(tv, () => AE.game.S.phase === 'rammed' || AE.game.sc === 'heart', null, 6000)); }
  // the heart: the peanut, then be his pacemaker, then CLEAR
  ok('Through the clog into his heart', await waitFor(tv, () => AE.game.sc === 'heart' && !AE.game.trans, null, 12000));
  await tv$(() => AE.game.popNut());
  ok('Peanut out of the valve: every phone says BEAT', await waitFor(tv, () => AE.game.S.phase === 'beat', null, 8000) && (await Promise.all(phones.map(p => waitFor(p, () => /BEAT/.test(document.getElementById('scr').textContent), null, 6000)))).every(Boolean));
  await tapB(phones[2], 0, 170);
  ok('A tap of BEAT is judged against the beat', await waitFor(tv, () => !!AE.game.F[2].lastTap, null, 6000));
  await tv.screenshot({ path: 'tests/out/tv-grampa-heart.png' });
  ok('INSIDE GRAMPA (the heart) draws in under 150 draw calls', (await draws()) < 150, await draws());
  { const d0 = await tv$(() => AE.game.deaths); await tv$(() => AE.game.beatsDone(0));
    await waitFor(tv, () => AE.game.S.phase === 'zap' && AE.game.S.zapT > 0.5, null, 8000);
    ok('The crew loses the beat: he flatlines once, and gets his CLEAR', await tv$(d => AE.game.deaths === d + 1 && AE.game.S.phase === 'zap' && !AE.game.ev, d0), JSON.stringify(await tv$(() => [AE.game.deaths, AE.game.S.phase, AE.game.ev && AE.game.ev.k])));
    await tv$(() => { AE.game.goto('heart'); AE.game.popNut(); }); await waitFor(tv, () => AE.game.S.phase === 'beat', null, 12000); }
  await tv$(() => AE.game.beatsDone(0.8));
  ok('Enough beats in time: 3, 2, 1...', await waitFor(tv, () => AE.game.S.phase === 'zap', null, 6000));
  await waitFor(tv, () => AE.game.S.zapT > 2.05, null, 8000);
  await Promise.all(phones.map((p, i) => tapB(p, 0, 180 + i)));
  ok('...CLEAR! ZAP on time fixes his heart', await waitFor(tv, () => AE.game.S.phase === 'fixed' && AE.game.S.zaps.size >= 4 && AE.game.heart > 50, null, 8000), JSON.stringify(await tv$(() => [AE.game.S.phase, AE.game.S.zaps && AE.game.S.zaps.size, AE.game.heart])));
  // out through the nose
  ok('Fixed: out through the nose', await waitFor(tv, () => AE.game.sc === 'exit' && !AE.game.trans, null, 15000));
  { const PL = await tv$(() => { const p = AE.game.pilot; AE.game.F[p].seat.on = false; return p; });
    ok('The pilot\'s phone goes to sleep: somebody else gets the stick', await waitFor(tv, p => AE.game.pilot >= 0 && AE.game.pilot !== p, PL, 20000) && await waitFor(phones[await tv$(() => AE.game.pilot)], () => /BOOST/.test(document.getElementById('scr').textContent), null, 6000));
    await tv$(p => { AE.game.F[p].seat.on = true; }, PL); }
  await tv$(() => AE.game.skip());
  ok('A sneeze at the end: HOLD ON', await waitFor(tv, () => AE.game.ev && AE.game.ev.k === 'hold', null, 15000));
  ok('Sneezed out into the cake: the drinks card opens', await waitFor(tv, () => AE.state === 'drinks' && !!AE.card, null, 40000));
  { const r = await tv$(() => AE.card.rows.map(r => [r.take, r.give, !!r.win]));
    ok('Grampa lives: everybody wins and the MVP hands out 3', r.every(x => x[2]) && r.filter(x => x[1] === 3).length === 1 && r.every(x => x[0] <= 3), JSON.stringify(r)); }
  }
  // ================= WILD WEST TRAIN JOB =================
  if (section('trainjob')) {
  await tally();
  await play('trainjob');
  ok('WILD WEST TRAIN JOB starts: seven outlaws on horseback chasing the gold train', await waitFor(tv, () => AE.state === 'game' && AE.game.def.id === 'trainjob' && AE.game.sc === 'ride' && AE.game.C.length === 7 && AE.game.C.every(c => c.st === 'ride'), null, 25000));
  ok('Every phone gets a stick and HOP', (await Promise.all(phones.map(p => waitFor(p, () => !!document.getElementById('zl') && /HOP/.test(document.querySelector('.bigb')?.textContent || ''))))).every(Boolean));
  await waitFor(tv, () => AE.game.S.live, null, 8000);
  { const za = await phones[1].locator('#zl').boundingBox(), ax = za.x + za.width / 2, ay = za.y + za.height / 2;
    await phones[1].mouse.move(ax, ay); await phones[1].mouse.down(); await phones[1].mouse.move(ax, ay - 60, { steps: 4 });
    ok('Stick up whips the horse to a gallop', await waitFor(tv, () => AE.game.C[1].h.v > 19 || AE.game.C[1].st !== 'ride', null, 8000), await tv$(() => AE.game.C[1].h.v)); await phones[1].mouse.up(); }
  const tjAlongside = () => tv$(() => { const c = AE.game.C[2]; if (c.st !== 'ride') return; c.h.x = 9; c.h.z = 2.6; c.h.vz = 0; c.h.v = 16.2; c.h.y = 0; c.stun = 0; c.k.hop = 0; });
  await tjAlongside();
  ok('Alongside a car the button turns into JUMP!', await waitFor(phones[2], () => /JUMP/.test(document.querySelector('.bigb')?.textContent || ''), null, 6000));
  for (let k = 0; k < 4 && (await tv$(() => AE.game.C[2].st)) === 'ride'; k++) { await tjAlongside(); await tv.waitForTimeout(150); await tapB(phones[2], 0, 90 + k * 20); await waitFor(tv, () => AE.game.C[2].st !== 'ride', null, 1500); }
  ok('...and JUMP! leaps off the horse onto the roof', await waitFor(tv, () => AE.game.C[2].st === 'leap' || AE.game.C[2].st === 'aboard', null, 5000), await tv$(() => AE.game.C[2].st));
  await tv.screenshot({ path: 'tests/out/tv-trainjob.png' });
  ok('WILD WEST TRAIN JOB draws in under 150 draw calls', (await draws()) < 150, await draws());
  await tv$(() => AE.game.goto('roof'));
  ok('THE ROOF: every phone gets PUNCH and DUCK', (await Promise.all(phones.map(p => waitFor(p, () => /PUNCH/.test(document.querySelector('.bigb[data-i="0"]')?.textContent || '') && /DUCK/.test(document.querySelector('.bigb[data-i="1"]')?.textContent || ''), null, 8000)))).every(Boolean));
  { await waitFor(tv, () => AE.game.guards.some(g => g.st === 'walk' || g.st === 'cool' || g.st === 'wind'), null, 10000);
    const hit = async () => { await tv$(() => { const G = AE.game, g = G.guards.find(g => ['walk', 'cool', 'wind', 'stun'].includes(g.st)), c = G.C[3]; if (g && c.st === 'roof') { c.x = g.x - 0.9; c.z = g.z; c.face = Math.PI / 2; c.stun = 0; } }); await tapB(phones[3], 0, 91); await tv.waitForTimeout(450); };
    for (let i = 0; i < 8 && !(await tv$(() => AE.game.C[3].s.guards > 0)); i++) await hit();
    ok('PUNCH knocks a railroad bull off the train', await waitFor(tv, () => AE.game.C[3].s.guards > 0, null, 4000)); }
  await tv$(() => AE.game.goto('safe'));
  ok('THE EXPRESS CAR: every phone gets PACK IT', (await Promise.all(phones.map(p => waitFor(p, () => /PACK IT/.test(document.querySelector('.bigb')?.textContent || ''), null, 8000)))).every(Boolean));
  { await waitFor(tv, () => AE.game.C[4].st === 'car', null, 6000);
    const p0 = await tv$(() => AE.game.S.pack); await tv$(() => { const G = AE.game, c = G.C[4]; c.x = G.SAFE_AT.x; c.z = G.SAFE_AT.z; c.vx = c.vz = 0; }); await tapB(phones[4], 0, 92);
    ok('PACK IT at the safe stuffs in dynamite', await waitFor(tv, p => AE.game.S.pack > p, p0, 5000)); }
  await tv$(() => AE.game.goto('posse'));
  { await waitFor(phones[5], () => /FIRE/.test(document.querySelector('.bigb')?.textContent || ''), null, 8000);
    const za = await phones[5].locator('#zl').boundingBox(), ax = za.x + za.width / 2, ay = za.y + za.height / 2, h0 = await tv$(() => AE.game.C[5].hx);
    await phones[5].mouse.move(ax, ay); await phones[5].mouse.down(); await phones[5].mouse.move(ax + 60, ay, { steps: 4 });
    ok('THE POSSE: your stick moves your crosshair', await waitFor(tv, h => AE.game.C[5].hx > h + 40, h0, 6000)); await phones[5].mouse.up();
    for (let k = 0; k < 3 && !(await tv$(() => AE.game.C[5].k.shots > 0)); k++) { await tv$(() => { AE.game.C[5].stun = 0; }); await tapB(phones[5], 0, 93 + k * 20); await waitFor(tv, () => AE.game.C[5].k.shots > 0, null, 1500); }
    ok('...and FIRE shoots', await waitFor(tv, () => AE.game.C[5].k.shots > 0, null, 4000)); }
  await tv$(() => AE.game.goto('steam'));
  ok('FULL STEAM: every phone gets SHOVEL and WHISTLE', (await Promise.all(phones.map(p => waitFor(p, () => /SHOVEL/.test(document.querySelector('.bigb[data-i="0"]')?.textContent || '') && /WHISTLE/.test(document.querySelector('.bigb[data-i="1"]')?.textContent || ''), null, 8000)))).every(Boolean));
  await tapB(phones[0], 0, 94);
  ok('SHOVEL puts coal in the fire', await waitFor(tv, () => AE.game.C[0].s.shovels > 0, null, 5000));
  await tv$(() => AE.game.goto('bridge'));
  ok('THE BRIDGE: every phone gets PLUNGE, and half the gang has to push', (await Promise.all(phones.map(p => waitFor(p, () => /PLUNGE/.test(document.querySelector('.bigb')?.textContent || ''), null, 8000)))).every(Boolean) && (await tv$(() => AE.game.S.need)) === 4);
  ok('The law comes over the trestle', await waitFor(tv, () => AE.game.S.law, null, 15000));
  await waitFor(tv, () => !AE.game.TR.visible || AE.game.TR.position.x > 46, null, 10000); // (the gang's own train has to be off the bridge first)
  for (let i = 0; i < 4; i++) { await tapB(phones[i], 0, 95 + i); await waitFor(tv, i => AE.game.S.pressed.size > i || !!AE.game.S.blown, i, 3000); }
  ok('Four on the plunger blow the bridge', await waitFor(tv, () => !!AE.game.S.blown, null, 5000), await tv$(() => AE.game.S.pressed.size));
  await tv$(() => AE.game.goto('crash'));
  ok('END OF THE LINE: every phone gets JUMP!', (await Promise.all(phones.map(p => waitFor(p, () => /JUMP/.test(document.querySelector('.bigb')?.textContent || ''), null, 8000)))).every(Boolean));
  await tapB(phones[6], 0, 99);
  ok('JUMP! leaps off the runaway train', await waitFor(tv, () => AE.game.C[6].st === 'jump', null, 5000), await tv$(() => AE.game.C[6].st));
  await tv$(() => AE.game.goto('street'));
  ok('MAIN STREET: every phone gets FIRE and DUCK', (await Promise.all(phones.map(p => waitFor(p, () => /FIRE/.test(document.querySelector('.bigb[data-i="0"]')?.textContent || '') && /DUCK/.test(document.querySelector('.bigb[data-i="1"]')?.textContent || ''), null, 8000)))).every(Boolean));
  { const b = phones[1].locator('.bigb[data-i="1"]'); await b.dispatchEvent('pointerdown', { pointerId: 100, pointerType: 'touch', bubbles: true });
    ok('Holding DUCK ducks behind the cover', await waitFor(tv, () => AE.game.C[1].k.duck && AE.game.C[1].ch.st.move === 'duck', null, 5000));
    await b.dispatchEvent('pointerup', { pointerId: 100, pointerType: 'touch', bubbles: true }); }
  ok('Deputies pop up in the windows', await waitFor(tv, () => AE.game.deputies.some(d => d.st === 'up' || d.st === 'aim' || d.st === 'rise'), null, 8000));
  await tv$(() => AE.game.goto('noon'));
  ok('HIGH NOON: every phone gets DRAW', (await Promise.all(phones.map(p => waitFor(p, () => /DRAW/.test(document.querySelector('.bigb')?.textContent || ''), null, 8000)))).every(Boolean));
  await tv$(() => { AE.game.shDraw = 30; }); await waitFor(tv, () => AE.game.S.ph === 'stare', null, 10000); await tapB(phones[1], 0, 101);
  ok('DRAW before the TV says so: you shoot your own foot and sit the round out', await waitFor(tv, () => AE.game.C[1].k.out && AE.game.C[1].s.foot === 1, null, 5000));
  await tv$(() => { AE.game.S.drawAt = 0; }); await waitFor(tv, () => AE.game.S.ph === 'draw', null, 5000); await tapB(phones[2], 0, 102);
  ok('DRAW on DRAW! is timed', await waitFor(tv, () => AE.game.C[2].k.rt != null, null, 5000));
  await tv$(() => { const G = AE.game; G.S.sh = G.C[2].k.rt + 0.05; });
  ok('...and quicker than the Sheriff takes his hat off', await waitFor(tv, () => AE.game.S.won === 1 && AE.game.C[2].s.fast === 1, null, 5000), await tv$(() => [AE.game.S.ph, AE.game.S.won]));
  await tv$(() => { AE.game.shDraw = null; AE.game.goto('split'); });
  ok('THE SPLIT: in secret, every phone picks SPLIT IT or TAKE IT ALL', (await Promise.all(phones.map(p => waitFor(p, () => !!document.querySelector('.opts button[data-id="split"]') && !!document.querySelector('.opts button[data-id="take"]'), null, 12000)))).every(Boolean));
  for (let i = 0; i < 7; i++) await tapOpt(phones[i], i === 3 ? 'take' : 'split').catch(() => { });
  ok('One takes it all and rides off with the gold', await waitFor(tv, () => AE.game.split && AE.game.split.kind === 'thief', null, 20000), await tv$(() => AE.game.split && AE.game.split.kind));
  ok('Wanted posters, the verdict, then the drinks card', await waitFor(tv, () => AE.state === 'drinks' && !!AE.card, null, 40000));
  { const r = await tv$(() => AE.card.rows.map(r => [r.take, r.give, !!r.win]));
    ok('The thief wins and hands out 2 more; everyone who trusted them drinks', r.length === 7 && r[3][2] && r[3][1] >= 2 && r.every((x, i) => i === 3 || x[0] >= 1), JSON.stringify(r)); }
  }
  // ================= SNOW GLOBE =================
  if (section('snowglobe')) {
  await tally();
  await play('snowglobe');
  ok('SNOW GLOBE starts: six tiny people in the town and one kid with the mittens on', await waitFor(tv, () => AE.state === 'game' && AE.game.def.id === 'snowglobe' && AE.game.kid >= 0 && AE.game.F.filter(f => f.role === 'in').length === 6 && AE.game.phase === 'live', null, 20000));
  { const sm = await smallText(); ok("SNOW GLOBE's words on the TV read from the couch: none under 13 px", !sm.length, JSON.stringify(sm)); }
  // the town is where the game is: its disc used to be a third of the TV's width, everyone in it a few pixels tall
  ok('The town in the glass fills close to half the TV\'s width (a third before)', await waitFor(tv, () => { const c = AE.game.camera, V = c.position.constructor, a = new V(-6, 0, 0).project(c), b = new V(6, 0, 0).project(c); return (b.x - a.x) / 2 >= 0.45; }, null, 4000),
    await tv$(() => { const c = AE.game.camera, V = c.position.constructor, a = new V(-6, 0, 0).project(c), b = new V(6, 0, 0).project(c); return Math.round((b.x - a.x) * 50); }));
  { const K = await tv$(() => AE.game.kid), H = [0, 1, 2, 3, 4, 5, 6].filter(i => i !== K);
    ok('The kid\'s phone gets a stick, SHAKE and SPIN', await waitFor(phones[K], () => /SHAKE/.test(document.querySelector('.bigb[data-i="0"]')?.textContent || '') && /SPIN/.test(document.querySelector('.bigb[data-i="1"]')?.textContent || ''), null, 8000));
    ok('Everyone in the town gets HOLD ON and HOP', (await Promise.all(H.map(i => waitFor(phones[i], () => /HOLD ON/.test(document.querySelector('.bigb[data-i="0"]')?.textContent || '') && /HOP/.test(document.querySelector('.bigb[data-i="1"]')?.textContent || ''), null, 8000)))).every(Boolean));
    { const za = await phones[K].locator('#zl').boundingBox(), ax = za.x + za.width / 2, ay = za.y + za.height / 2;
      await phones[K].mouse.move(ax, ay); await phones[K].mouse.down(); await phones[K].mouse.move(ax + 70, ay, { steps: 4 });
      ok('The kid\'s stick tilts the globe (right side down), and the town feels the slope', await waitFor(tv, () => AE.game.tilt.z < -0.15 && AE.game.grav[0] > 0.1, null, 8000), JSON.stringify(await tv$(() => [AE.game.tilt, AE.game.grav])));
      await phones[K].mouse.up(); await waitFor(tv, () => Math.abs(AE.game.tilt.z) < 0.05, null, 8000); }
    { const h = H[0]; await tv$(i => AE.game.place(i, -1.5, -1.5), h); const za = await phones[h].locator('#zl').boundingBox(), ax = za.x + za.width / 2, ay = za.y + za.height / 2;
      await phones[h].mouse.move(ax, ay); await phones[h].mouse.down(); await phones[h].mouse.move(ax + 60, ay, { steps: 4 });
      ok('A town stick runs their tiny person', await waitFor(tv, i => Math.hypot(AE.game.F[i].x + 1.5, AE.game.F[i].z + 1.5) > 0.8, h, 8000)); await phones[h].mouse.up(); }
    // HOLD ON by the tree: the shake leaves you on the ground (it costs grip)
    { const h = H[1]; await tv$(i => AE.game.place(i, 0, 0.5), h); const b = phones[h].locator('.bigb[data-i="0"]'); await b.dispatchEvent('pointerdown', { pointerId: 81, pointerType: 'touch', bubbles: true });
      ok('Holding HOLD ON next to the tree grabs it', await waitFor(tv, i => !!AE.game.F[i].hold && AE.game.F[i].hold.n === 'THE TREE', h, 6000));
      for (const i of H.slice(2, 4)) await tv$(i => AE.game.place(i, 1.5 + i * 0.1, 1.5), i);
      await tapB(phones[K], 0, 82);
      ok('SHAKE throws the others into the water...', await waitFor(tv, a => a.some(i => AE.game.F[i].y > 0.2), H.slice(2, 4), 6000));
      ok('...but whoever holds on stays down, and loses grip', await tv$(i => AE.game.F[i].y === 0 && AE.game.F[i].grip < 0.8, h));
      // a grip that runs out lets go by itself (that frame used to throw), and HOLD ON from a little way off runs you to the thing
      ok('A grip that runs out lets go, and nothing breaks', await tv$(i => { const f = AE.game.F[i]; f.grip = 0.001; try { AE.game.update(1 / 30); return !f.hold && f.grip < 0.05; } catch (e) { return String(e); } }, h) === true);
      await tv$(i => { AE.game.place(i, 0, 1.7); AE.game.F[i].grip = 1; }, h);
      ok('HOLD ON from a little way off runs you to the tree and grabs it', await waitFor(tv, i => !!AE.game.F[i].hold && AE.game.F[i].hold.n === 'THE TREE', h, 6000));
      ok('The lamp, the snowman and the sign have room for one each, the tree for two', await tv$(a => { const G = AE.game, [i, j, k] = a; G.place(j, 0.3, 0.6); G.place(k, -0.4, 0.6); G.F[j].grip = G.F[k].grip = 1; return G.room(0) === 1 && G.hold(j) && G.room(0) === 0 && !G.hold(k); }, [h, H[2], H[3]]));
      await b.dispatchEvent('pointerup', { pointerId: 81, pointerType: 'touch', bubbles: true }); await phones[h].evaluate(() => dispatchEvent(new PointerEvent('pointerup', { pointerId: 81, pointerType: 'touch', bubbles: true }))); }
    // the kid holds the globe up: at full tilt every bit of its foot is over the table (the low side of the town used to sink through it)
    ok('At full tilt the low side of the globe stays above the table', await waitFor(tv, () => { const G = AE.game; G.setTilt(0, 0.55); G.update(1 / 60); const g = G.F[0].ch.root.parent.parent, v = G.camera.position.clone(); let low = 9; for (let a = 0; a < 6.3; a += 0.2) low = Math.min(low, v.set(Math.cos(a) * 7.7, 0, Math.sin(a) * 7.7).applyMatrix4(g.matrixWorld).y); window.__low = low; return low > 0; }, null, 6000), await tv$(() => window.__low));
    await tv.screenshot({ path: 'tests/out/tv-snowglobe.png' });
    ok('SNOW GLOBE draws in under 150 draw calls', (await draws()) < 150, await draws());
    // over the edge: into the gutter, and the phone turns into BUBBLE
    const f1 = H[4]; await tv$(i => AE.game.place(i, 6.3, 0), f1);
    ok('Past the edge of the town you fall in the gutter', await waitFor(tv, i => AE.game.F[i].out && AE.game.F[i].falls === 1, f1, 6000));
    ok('...and your phone gets BUBBLE', await waitFor(phones[f1], () => /BUBBLE/.test(document.querySelector('.bigb[data-i="0"]')?.textContent || ''), null, 8000));
    await tapB(phones[f1], 0, 83);
    ok('BUBBLE blows bubbles up from the gutter', await waitFor(tv, i => AE.game.F[i].bubCD > 0, f1, 6000));
    { const h = H[0]; let hit = false; // the bubble goes for the nearest friend in front of the one who blew it (straight across, they all popped on the tree)
      for (let k = 0; k < 3 && !hit; k++) { await tv$(a => { const G = AE.game, f = G.F[a[0]]; f.bubCD = 0; f.ga = 1.25; for (const o of G.F) if (o.role === 'in' && o.i !== a[0] && o.i !== a[1]) G.place(o.i, -3 - o.i * 0.1, -0.4); const c = Math.cos(f.ga), z = Math.sin(f.ga); G.place(a[1], c * 3.6, z * 3.6); G.bubble(a[0]); }, [f1, h]); hit = await waitFor(tv, a => AE.game.F[a[1]].hit === AE.game.F[a[0]], [f1, h], 3000); }
      ok('A bubble rolls across the town and lifts the friend it meets', hit); }
    await phones[f1].screenshot({ path: 'tests/out/phone-snowglobe.png' });
    { const h = H[5]; await tv$(i => { const G = AE.game; G.trainAt(0); G.place(i, Math.cos(0.55) * 5.35, Math.sin(0.55) * 5.35); }, h);
      ok('The toy train going round bowls over whoever stands on the track', await waitFor(tv, i => AE.game.F[i].trainT > 0 || AE.game.F[i].out, h, 8000), JSON.stringify(await tv$(i => [AE.game.train, AE.game.F[i].x, AE.game.F[i].z], h))); }
    { const h = H[0]; await tv$(i => { const G = AE.game, f = G.F[i]; G.place(i, -1, 1); G.drop('BOOTS', -1, 1.2); }, h);
      ok('Touching a pickup takes it: SPIKED BOOTS', await waitFor(tv, i => AE.game.F[i].boots > 0, h, 6000));
      ok('...and the phone says so', await waitFor(phones[h], () => /BOOTS/.test(document.getElementById('pmsg').textContent), null, 6000)); }
    await tv$(() => AE.game.swat(-1));
    { // from the left: the arm must lead away from the glass (the line that turns the paw round was cut off by a comment, and the arm lay straight through the globe)
      const away = await waitFor(tv, () => { const paw = AE.game.scene.getObjectByName('paw'); return AE.game.cat === 'swipe' && paw.visible && paw.children[0].getWorldPosition(paw.position.clone()).x < paw.position.x - 5; }, null, 6000);
      ok('The cat swats the globe: eyes first, then the paw', await waitFor(tv, () => AE.game.cat === 'idle', null, 6000));
      ok('From the left the cat\'s arm leads away to the left, not through the globe', away); }
    { await waitFor(tv, () => AE.game.F.some(f => f.role === 'in' && !f.out), null, 1000); await tv$(() => AE.game.nap());
      ok('A kid nobody is steering: the globe goes on by itself, and they are not paid for it', await waitFor(tv, () => AE.game.auto && Math.hypot(AE.game.tilt.x, AE.game.tilt.z) > 0.2, null, 8000)); }
    await tv$(() => AE.game.skip());
    ok('Time up: the round ends and the drinks card opens', await waitFor(tv, () => AE.state === 'drinks' && !!AE.card, null, 30000));
    { const r = await tv$(() => AE.card.rows.map(r => [r.take, r.give, !!r.win])); ok('Whoever fell in drinks; somebody wins', r[f1][0] >= 1 && r.some(x => x[2]), JSON.stringify(r)); } }
  }
  // ================= MOWER =================
  if (section('mower')) {
  await tally();
  await play('mower');
  ok('MOWER starts: seven mowers on a tiny planet, and they start cutting', await waitFor(tv, () => AE.state === 'game' && AE.game.def.id === 'mower' && AE.game.F.length === 7 && AE.game.phase === 'live' && AE.game.counts().some(c => c > 0), null, 20000));
  ok('Every phone gets a stick and TURBO', (await Promise.all(phones.map(p => waitFor(p, () => /TURBO/.test(document.querySelector('.bigb[data-i="0"]')?.textContent || ''), null, 8000)))).every(Boolean));
  { const sp = await tv$(() => AE.game.openSpot());
    await tv$(([x, y, z]) => { const G = AE.game; G.place(0, x, y, z); G.place(0, x, y, z, ...G.point(0, -1, 0.2)); }, sp); // facing the other way
    const za = await phones[0].locator('#zl').boundingBox(), ax = za.x + za.width / 2, ay = za.y + za.height / 2;
    await phones[0].mouse.move(ax, ay); await phones[0].mouse.down(); await phones[0].mouse.move(ax + 70, ay, { steps: 4 });
    ok('The mower comes round to where the stick points on the TV', await waitFor(tv, () => { const G = AE.game, f = G.F[0], w = G.point(0, 1, 0); f.stall = false; f.safe = 1; return f.h.x * w[0] + f.h.y * w[1] + f.h.z * w[2] > 0.95; }, null, 8000));
    await phones[0].mouse.up();
    ok('Mowing turns the grass your colour', await tv$(() => { const G = AE.game; let k = 0; for (let i = 0; i < G.cellCount(); i++) if (G.owner(i) === 0) k++; return G.F[0].cells > 0 && k === G.F[0].cells; })); }
  // round the back: the mirror has the mower and its name, and the stick goes by the mirror's picture. (A picture turns with the crowd: asked in the same breath as the move.)
  { const r = await tv$(() => { const G = AE.game, f = G.F[0], c = G.camDir, u = G.camUp; G.place(0, -c.x, -c.y, -c.z); const right = u.clone().cross(c).negate(), a = G.point(0, 1, 0), b = G.point(0, 0, 1);
      return [f.far, a[0] * right.x + a[1] * right.y + a[2] * right.z, b[0] * u.x + b[1] * u.y + b[2] * u.z]; });
    ok('On the far side the stick goes by the mirror: right is right there, and up is up', r[0] && r[1] > 0.95 && r[2] > 0.95, JSON.stringify(r)); }
  ok('...and every name is in one of the two pictures: the far ones in the mirror', await waitFor(tv, () => { const G = AE.game; return G.F.some(f => f.far) && G.F.every(f => f.tag.visible === !f.far); }, null, 6000));
  { const r = await tv$(() => { const m = document.querySelector('.mw-mirror').getBoundingClientRect(), L = AE.game.layout(); return [m.left > L.cx + L.size * 0.4, m.right <= innerWidth, m.bottom < document.querySelector('.mw-bar').getBoundingClientRect().top]; });
    ok('The mirror stands beside the planet, over the lawn bar', r.every(Boolean), JSON.stringify(r)); }
  // stealing: paint a patch round mower 0 in mower 2's colour, and let mower 0 drive over it
  { const sp = await tv$(() => AE.game.openSpot());
    await tv$(([x, y, z]) => { const G = AE.game; G.place(0, x, y, z, -y, x, 0.3); G.paint(0, 2, 2.5); }, sp);
    ok('Driving over someone else\'s stripes steals them', await waitFor(tv, () => AE.game.F[0].stolen > 0 && AE.game.F[2].lost > 0, null, 8000), JSON.stringify(await tv$(() => [AE.game.F[0].stolen, AE.game.F[2].lost]))); }
  // ramming: mower 1 just ahead of mower 0, same way; TURBO on phone 0 kills mower 1's engine
  { const sp = await tv$(() => AE.game.openSpot());
    await tv$(([x, y, z]) => { const G = AE.game, p = new G.F[0].p.constructor(x, y, z).normalize(), h = new G.F[0].p.constructor(-y, x, 0.3); h.addScaledVector(p, -h.dot(p)).normalize();
      const q = p.clone().multiplyScalar(Math.cos(0.2)).addScaledVector(h, Math.sin(0.2)), hq = h.clone().multiplyScalar(Math.cos(0.2)).addScaledVector(p, -Math.sin(0.2));
      G.place(0, p.x, p.y, p.z, h.x, h.y, h.z); G.place(1, q.x, q.y, q.z, hq.x, hq.y, hq.z); G.F[0].turboCD = 0; G.F[1].safe = 0; }, sp);
    await tapB(phones[0], 0, 121);
    ok('TURBO into someone kills their engine', await waitFor(tv, () => AE.game.F[1].stall && AE.game.F[0].rams === 1, null, 6000), JSON.stringify(await tv$(() => [AE.game.F[0].turbo, AE.game.F[0].p.distanceTo(AE.game.F[1].p) * 7, AE.game.F[1].stall])));
    ok('...and their phone says PULL!', await waitFor(phones[1], () => /PULL/.test(document.querySelector('.bigb[data-i="0"]')?.textContent || ''), null, 6000));
    await tapB(phones[1], 0, 122);
    ok('A tap on PULL! pulls the cord', await waitFor(tv, () => AE.game.F[1].pulls >= 1 || !AE.game.F[1].stall, null, 4000));
    for (let k = 0; k < 6; k++) { if (!(await tv$(() => AE.game.F[1].stall))) break; const was = await tv$(() => AE.game.F[1].pulls); await tapB(phones[1], 0, 123 + k); await waitFor(tv, w => AE.game.F[1].pulls !== w || !AE.game.F[1].stall, was, 3000); }
    ok('Four pulls and the engine starts again', await waitFor(tv, () => !AE.game.F[1].stall, null, 8000));
    ok('...and the phone goes back to TURBO', await waitFor(phones[1], () => /TURBO/.test(document.querySelector('.bigb[data-i="0"]')?.textContent || ''), null, 6000)); }
  // A gnome right under mower 3's deck, out in the open: hit on the very next frame. (The yard's own gnomes are in the
  // way too: left alone, mower 3 drives into one about six seconds in. With the gnome 1.4 ahead, GitHub's slow TV twice saw
  // it knocked flying without mower 3's count going up: some other mower, or a frame we don't see, got there first.)
  ok('An open spot for a test keeps away from the mowers too', await tv$(() => { const G = AE.game; for (let k = 0; k < 30; k++) { const [x, y, z] = G.openSpot(); if (G.F.some(f => Math.hypot(f.p.x - x, f.p.y - y, f.p.z - z) * 7 < 2.5)) return false; } return true; }));
  { const sp = await tv$(() => AE.game.openSpot());
    const was = await tv$(([x, y, z]) => { const G = AE.game, f = G.F[3]; G.place(3, x, y, z, -y, x, 0.3); f.safe = 0; f.stall = false; G.gnomeAt(0, 3, 0.5); return f.gnomesHit; }, sp);
    ok('Hitting a gnome kills your engine, and the gnome flies', await waitFor(tv, n => { const G = AE.game, f = G.F[3], g = G.gnomes[0]; return f.gnomesHit === n + 1 && f.stall && (g.fly > 0 || g.gone > 0); }, was, 6000),
      JSON.stringify(await tv$(n => { const G = AE.game, f = G.F[3], g = G.gnomes[0]; return { hits: [n, f.gnomesHit], stalled: f.stall, safe: f.safe, gnome: g.fly > 0 ? 'flying' : g.gone > 0 ? 'gone' : 'standing', apart: +(g.p.distanceTo(f.p) * 7).toFixed(2), others: G.F.map(o => +(g.p.distanceTo(o.p) * 7).toFixed(1)), phase: G.phase }; }, was))); }
  await tv$(() => AE.game.spawnCan(4));
  ok('The gas can gives a BIG DECK', await waitFor(tv, () => AE.game.F[4].big > 0, null, 4000));
  await tv$(() => AE.game.dogOut());
  ok('The dog gets out and goes after whoever has the most lawn', await waitFor(tv, () => { const G = AE.game, best = Math.max(...G.F.filter(f => !f.stall).map(f => f.cells)); return G.dog.out && G.dog.tgt && G.dog.tgt.cells === best; }, null, 4000));
  await tv.screenshot({ path: 'tests/out/tv-mower.png' });
  ok('MOWER draws in under 150 draw calls (the far-side mirror included)', (await draws()) < 150, await draws());
  await phones[0].screenshot({ path: 'tests/out/phone-mower.png' });
  await tv$(() => AE.game.skip());
  ok('Dad gets home: the buzzer, then the drinks card', await waitFor(tv, () => AE.state === 'drinks' && !!AE.card, null, 30000));
  { const r = await tv$(() => AE.card.rows.map(r => [r.take, r.give, !!r.win]));
    ok('Most lawn wins and hands out 2; a dead engine is a drink', r.length === 7 && r.some(x => x[2] && x[1] >= 2) && r[1][0] >= 1 && r[3][0] >= 1, JSON.stringify(r)); }
  }
  // ================= DRONE STRIKE =================
  if (section('dronestrike')) {
  await tally();
  await play('dronestrike');
  ok('DRONE STRIKE starts: one pilot on the deck, six hiders in the yard', await waitFor(tv, () => AE.state === 'game' && AE.game.def.id === 'dronestrike' && !!AE.game.pilot && AE.game.Cs.filter(c => !c.pilot).length === 6, null, 20000));
  ok('The drone goes up after the hide', await waitFor(tv, () => AE.game.phase === 'strike', null, 10000));
  { const PI = await tv$(() => AE.seats.list.indexOf(AE.game.pilot.seat)), HI = (PI + 1) % 7, HJ = (PI + 2) % 7, HK = (PI + 3) % 7;
    ok('The pilot gets DROP and SCAN; everyone else gets DIVE', await waitFor(phones[PI], () => /DROP/.test(document.getElementById('scr').textContent) && /SCAN/.test(document.getElementById('scr').textContent), null, 8000) && (await Promise.all(phones.map((p, i) => i === PI ? true : waitFor(p, () => /DIVE/.test(document.getElementById('scr').textContent), null, 8000)))).every(Boolean));
    await tv$(i => AE.game.place(i, 4, -1), HI);
    { const x0 = await tv$(i => AE.game.Cs[i].x, HI), za = await phones[HI].locator('#zl').boundingBox(), ax = za.x + za.width / 2, ay = za.y + za.height / 2;
      await phones[HI].mouse.move(ax, ay); await phones[HI].mouse.down(); await phones[HI].mouse.move(ax + 60, ay, { steps: 4 });
      ok('A hider\'s stick runs them across the grass', await waitFor(tv, ([i, x]) => AE.game.Cs[i].x > x + 1, [HI, x0], 8000)); await phones[HI].mouse.up(); }
    await tv$(i => AE.game.place(i, -9.2, -4.3), HJ);
    ok('Under the gazebo a hider vanishes from the drone cam, and the phone says where they are', await waitFor(tv, i => { const c = AE.game.Cs[i]; return c.hid && c.hid.name === 'THE GAZEBO' && !c.ch.root.visible; }, HJ, 5000) && await waitFor(phones[HJ], () => /UNDER THE GAZEBO/.test(document.getElementById('scr').textContent), null, 6000));
    const aim = () => tv$(i => { const G = AE.game; G.place(i, 4, -1); Object.assign(G.drone, { x: 4, z: -1, vx: 0, vz: 0, cool: 0, balls: 3 }); }, HI);
    await aim(); await tapB(phones[PI], 0, 111);
    if (!await waitFor(tv, () => AE.game.balls.length > 0 || AE.game.drone.balls < 3, null, 2500)) { await aim(); await tapB(phones[PI], 0, 112); } // one retry: a headless frame can miss the tap
    ok('DROP lets a balloon go: out in the open it soaks you', await waitFor(tv, i => AE.game.Cs[i].out && AE.game.Cs[i].soaked === 1, HI, 5000), JSON.stringify(await tv$(i => [AE.game.Cs[i].x, AE.game.Cs[i].z, AE.game.drone.x, AE.game.drone.z, AE.game.drone.balls], HI)));
    ok('...and the soaked phone gets HECKLE', await waitFor(phones[HI], () => /HECKLE/.test(document.getElementById('scr').textContent), null, 6000));
    { const hp0 = await tv$(i => { const G = AE.game; G.place(i, 10.6, 2.3); return G.covers.find(c => c.name === 'THE PLAYHOUSE').hp; }, HK);
      await waitFor(tv, i => !!AE.game.Cs[i].hid, HK, 3000); await tv$(() => AE.game.drop(10.6, 2.3));
      ok('A balloon on a cover hurts the cover, not whoever is under it', await waitFor(tv, h => AE.game.covers.find(c => c.name === 'THE PLAYHOUSE').hp < h, hp0, 5000) && await tv$(i => !AE.game.Cs[i].out, HK)); }
    // (treetops and roofs were drawn up to 2.3 m from the place they hid you, and the drone up to 4 m from the ring it bombs)
    { const off = await tv$(() => { const G = AE.game, cam = G.camera, V = cam.position.constructor; cam.updateMatrixWorld();
        const ground = v => { const d = v.project(cam).unproject(cam).sub(cam.position).normalize(); return cam.position.clone().addScaledVector(d, -cam.position.y / d.y); };
        return Math.max(...G.covers.filter(c => !c.wrecked).map(c => { const g = ground(new V().setFromMatrixPosition(c.top.matrixWorld)); return Math.hypot(g.x - c.x, g.z - c.z); })); });
      ok('Every cover is drawn over the very place it hides you', off < 0.35, off.toFixed(2)); }
    { await tv$(i => { const G = AE.game, c = G.covers.find(c => c.name === 'THE UMBRELLA'); c.hp = 1; G.place(i, c.x, c.z); }, HK);
      await waitFor(tv, i => !!AE.game.Cs[i].hid && AE.game.Cs[i].hid.name === 'THE UMBRELLA', HK, 3000); await tv$(() => AE.game.drop(5.6, 2));
      ok('The balloon that breaks a cover leaves whoever was under it dry', await waitFor(tv, () => AE.game.covers.find(c => c.name === 'THE UMBRELLA').wrecked, null, 5000) && await tv$(i => !AE.game.Cs[i].out && !AE.game.Cs[i].hid, HK)); }
    { let hit = false; for (let k = 0; k < 4 && !hit; k++) { await tv$(i => { const G = AE.game; G.Cs[i].heck = 0; Object.assign(G.drone, { x: 0, z: 3, vx: 0, vz: 0, stun: 0, grace: 0 }); }, HI); await tapB(phones[HI], 0, 150 + k); hit = await waitFor(tv, () => AE.game.drone.stun > 0, null, 2500); }
      ok('HECKLE throws a flip-flop that knocks the drone about', hit); }
    { const s0 = await tv$(() => { const G = AE.game; G.pilot.idle = 1e10; return G.pilot.score; });
      ok('A pilot who has fallen asleep: the drone flies itself, and says so', await waitFor(tv, () => AE.game.drone.auto && Math.hypot(AE.game.drone.vx, AE.game.drone.vz) > 1 && /AUTOPILOT/.test(document.querySelector('.hud-dronestrike .pil').textContent), null, 6000) && await tv$(s => AE.game.pilot.score === s, s0));
      await tv$(() => { AE.game.pilot.idle = 0; }); }
    await tv$(() => { AE.game.drone.scanCd = 0; });
    await tapB(phones[PI], 1, 113);
    if (!await waitFor(tv, () => AE.game.drone.scanT > 0, null, 2500)) await tapB(phones[PI], 1, 114);
    ok('SCAN turns the drone cam to thermal', await waitFor(tv, () => document.getElementById('ae-hud').classList.contains('scan'), null, 5000));
    { const s0 = await tv$(i => { const G = AE.game; G.place(i, 4, -2); G.spawnCan(4, -2); return G.Cs[i].score; }, HK);
      ok('Running over a beer scores a point', await waitFor(tv, ([i, s]) => AE.game.Cs[i].score > s, [HK, s0], 4000)); }
    await tv.waitForTimeout(300); await tv.screenshot({ path: 'tests/out/tv-dronestrike.png' });
    ok('DRONE STRIKE draws in under 150 draw calls', (await draws()) < 150, await draws());
    await tv$(() => AE.game.end());
    ok('One round (dsr=1): the drinks card opens', await waitFor(tv, () => AE.state === 'drinks' && !!AE.card, null, 20000));
    { const r = await tv$(() => AE.card.rows.map(r => [r.take, r.give, !!r.win]));
      ok('The soaked hider drinks; the top score hands out 2', r[HI][0] >= 1 && r.some(x => x[2] && x[1] === 2), JSON.stringify(r)); } }
  }
  // ================= CHASE CAM =================
  if (section('chasecam')) {
  await waitFor(tv, () => AE.state === 'drinks' && AE.card && AE.card.phase === 'tally', null, 15000);
  await play('chasecam');
  ok('CHASE CAM starts: seven runners and the camera bike roll', await waitFor(tv, () => AE.state === 'game' && AE.game.def.id === 'chasecam' && AE.game.C.length === 7 && AE.game.phase === 'run', null, 20000));
  await tv$(() => { const G = AE.game; G.safe = true; G.rewind(12); }); // (nobody holds these phones: with nobody cut and the road wound back, a slow machine has the time to look)
  ok('Every phone gets a stick with JUMP and SLIDE', (await Promise.all(phones.map(p => waitFor(p, () => /JUMP/.test(document.querySelector('.bigb[data-i="0"]')?.textContent || '') && /SLIDE/.test(document.querySelector('.bigb[data-i="1"]')?.textContent || ''), null, 8000)))).every(Boolean));
  // a fork: the first runner to it picks the side, the bike goes with them (a star a little left of the middle was cut behind the wall by their own camera)
  { const f = await tv$(() => { const G = AE.game, f = G.feats.find(f => f.k === 'split'); G.rewind(f.d - f.l / 2 - 4); G.C.forEach((c, i) => G.place(i, c.d, -1)); return { d: f.d, l: f.l }; });
    const r = await waitFor(tv, f => { const G = AE.game, k = G.feats.find(x => x.k === 'split'); return k.side && G.camD > f.d - f.l / 2 + 1; }, f, 15000) && await tv$(() => { const G = AE.game, k = G.feats.find(x => x.k === 'split'); return { side: k.side, cam: G.camLat, star: G.lead.lat, off: G.lead.offT }; });
    ok('At a fork the camera takes the star\'s side of the wall', r && r.side === -1 && r.cam < 0 && r.star < 0 && r.off < 0.4, JSON.stringify(r)); }
  for (let k = 0; k < 3 && !(await tv$(() => AE.game.C[0].y > 0.05 || AE.game.C[0].vy > 0)); k++) { await tv$(() => AE.game.rewind(12)); await tapB(phones[0], 0, 120 + k); await waitFor(tv, () => AE.game.C[0].y > 0.05 || AE.game.C[0].vy > 0, null, 1500); }
  ok('JUMP jumps', await tv$(() => AE.game.C[0].y > 0.05 || AE.game.C[0].vy > 0 || AE.game.C[0].out));
  for (let k = 0; k < 3 && !(await tv$(() => AE.game.C[1].slide > 0 || AE.game.C[1].trips > 0)); k++) { await tv$(() => { const G = AE.game; G.rewind(12); G.place(1, 12.5, -2.5); }); await tapB(phones[1], 1, 130 + k); await waitFor(tv, () => AE.game.C[1].slide > 0 || AE.game.C[1].trips > 0, null, 1500); }
  ok('SLIDE slides', await tv$(() => AE.game.C[1].slide > 0 || AE.game.C[1].trips > 0 || AE.game.C[1].out));
  await tv.screenshot({ path: 'tests/out/tv-chasecam.png' });
  // (these tags kept one size at any distance in a way the shell could not measure: its smallest-tag rule blew them up to four times the size)
  const tagPx = () => tv$(() => { const G = AE.game, cam = G.camera, m = cam.matrixWorldInverse.elements; return AE.state !== 'game' ? 0 : Math.max(...G.C.filter(c => !c.out && c.tag.visible).map(c => { const e = c.tag.matrixWorld.elements, dep = -(m[2] * e[12] + m[6] * e[13] + m[10] * e[14] + m[14]); return dep < 1 ? 0 : Math.hypot(e[4], e[5], e[6]) * cam.projectionMatrix.elements[5] / 2 * 720 / (c.tag.material.sizeAttenuation ? dep : 1); })); });
  { const px = await tagPx(); ok('A name in CHASE CAM is no taller than a head', px < 80, px); }
  ok('CHASE CAM draws in under 200 draw calls', (await draws()) < 200, await draws());
  await tv$(() => { const G = AE.game; G.rewind(12); G.safe = false; if (G.phase === 'run' && !G.C[2].out) G.place(2, G.camD - 8, 0); });
  ok('Dropping behind the camera fills the bar, then CUT', await waitFor(tv, () => AE.state !== 'game' || AE.game.phase !== 'run' || AE.game.C[2].out || AE.game.C[2].offT > 0.5, null, 4000) && await waitFor(tv, () => AE.state !== 'game' || AE.game.phase !== 'run' || AE.game.C[2].out, null, 6000));
  ok('A cut runner\'s phone gets DROP A CRATE', await tv$(() => AE.state !== 'game' || AE.game.phase !== 'run') || await waitFor(phones[2], () => /DROP A CRATE/.test(document.getElementById('scr').textContent), null, 6000));
  if (await tv$(() => AE.state === 'game' && AE.game.phase === 'run' && AE.game.C[2].out)) {
    await tv$(() => { AE.game.C[2].crateT = 0; }); await tapB(phones[2], 0, 140);
    ok('DROP A CRATE drops one in front of the star', await waitFor(tv, () => AE.state !== 'game' || AE.game.phase !== 'run' || AE.game.crates.some(k => k.on && k.by === AE.game.C[2]), null, 5000));
    await tv$(() => { const G = AE.game, k = G.crates.find(k => k.on && k.by === G.C[2]); if (k && G.phase === 'run') { G.lead.safeT = 0; G.lead.y = G.lead.vy = 0; G.lead.down = 0; G.lead.jb = 0; Object.assign(k, { d: G.lead.d + 1.2, lat: G.lead.lat, y: 0 }); } });
    ok('A crate that trips someone puts its dropper back in the movie', await waitFor(tv, () => AE.state !== 'game' || AE.game.phase !== 'run' || (AE.game.C[2].back && AE.game.C[2].pts >= 1), null, 6000));
    ok('...and the phone gets JUMP and SLIDE again', await waitFor(phones[2], () => /JUMP/.test(document.getElementById('scr').textContent), null, 6000) || await tv$(() => AE.state !== 'game' || AE.game.phase !== 'run' || AE.game.C[2].out));
  }
  ok('The scene ends and the drinks card opens', await waitFor(tv, () => AE.state === 'drinks' && AE.card, null, 120000));
  { const r = await tv$(() => AE.card.rows.map(r => [r.take, r.give, !!r.win])); ok('Every cut is a sip, the star hands out 3', r.filter(x => x[2]).length >= 1 && r.every(x => x[2] ? x[1] === 3 : x[1] === 0) && r.reduce((a, x) => a + x[0], 0) >= 1, JSON.stringify(r)); }
  await waitFor(tv, () => AE.card.phase === 'tally', null, 12000);
  }
  // ================= ORBIT =================
  if (section('orbit')) {
  await tally();
  await play('orbit');
  ok('ORBIT starts: a tiny planet, one friend is the moon, six run round it', await waitFor(tv, () => AE.state === 'game' && AE.game.def.id === 'orbit' && AE.game.F.length === 7 && AE.game.moonIdx >= 0 && AE.game.phase === 'play', null, 20000));
  { const M = await tv$(() => AE.game.moonIdx), H = [0, 1, 2, 3, 4, 5, 6].filter(i => i !== M);
    const dist = ([i, p]) => { const f = AE.game.F[i]; return Math.acos(Math.min(1, f.p.x * p[0] + f.p.y * p[1] + f.p.z * p[2])) * AE.game.R; };
    ok('The moon\'s phone gets a stick, DROP and SHOWER', await waitFor(phones[M], () => /DROP/.test(document.querySelector('.bigb[data-i="0"]')?.textContent || '') && /SHOWER/.test(document.querySelector('.bigb[data-i="1"]')?.textContent || ''), null, 8000));
    ok('Everyone on the planet gets a stick and DIVE', (await Promise.all(H.map(i => waitFor(phones[i], () => /DIVE/.test(document.querySelector('.bigb')?.textContent || ''), null, 8000)))).every(Boolean));
    { const h = H[0], p0 = await tv$(i => { const p = AE.game.F[i].p; return [p.x, p.y, p.z]; }, h), za = await phones[h].locator('#zl').boundingBox(), ax = za.x + za.width / 2, ay = za.y + za.height / 2;
      await phones[h].mouse.move(ax, ay); await phones[h].mouse.down(); await phones[h].mouse.move(ax + 60, ay - 20, { steps: 4 });
      ok('A runner\'s stick runs them round the planet', await waitFor(tv, ([i, p]) => { const f = AE.game.F[i]; return Math.acos(Math.min(1, f.p.x * p[0] + f.p.y * p[1] + f.p.z * p[2])) * AE.game.R > 1.5; }, [h, p0], 8000)); await phones[h].mouse.up(); }
    { const s0 = await tv$(() => { const s = AE.game.moon.sub; return [s.x, s.y, s.z]; }), za = await phones[M].locator('#zl').boundingBox(), ax = za.x + za.width / 2, ay = za.y + za.height / 2;
      await phones[M].mouse.move(ax, ay); await phones[M].mouse.down(); await phones[M].mouse.move(ax - 60, ay, { steps: 4 });
      ok('The moon\'s stick flies the moon round the planet', await waitFor(tv, s => { const m = AE.game.moon.sub; return m.x * s[0] + m.y * s[1] + m.z * s[2] < 0.97; }, s0, 8000)); await phones[M].mouse.up(); }
    // nobody plays blind: a runner put on the far side of the planet is pulled round to where the TV sees them
    await tv$(i => { const G = AE.game, c = G.camera.position; G.F[i].safe = 99; G.place(i, -c.x + 1, -c.y + 1, -c.z); }, H[5]);
    ok('Nobody is left behind the planet: the moon pulls them round to the side the TV shows', await waitFor(tv, i => { const G = AE.game, c = G.camera.position, p = G.F[i].p; return (c.x * p.x + c.y * p.y + c.z * p.z) / c.length() > 0.25; }, H[5], 8000));
    await tv$(i => { AE.game.F[i].safe = 0; }, H[5]);
    // DROP over a runner who stands still: the meteor lands on them, they are off the planet, and it leaves moon rocks
    const h1 = H[1];
    for (let k = 0; k < 3 && !(await tv$(i => AE.game.F[i].out, h1)); k++) {
      await tv$(i => { const G = AE.game; G.F[i].safe = 0; G.F[i].shield = false; G.aimAt(i); G.moon.cd = 0; }, h1); await tv.waitForTimeout(150);
      await tapB(phones[M], 0, 110 + k); await waitFor(tv, i => AE.game.meteors.length > 0 || AE.game.F[i].out, h1, 3000);
      await waitFor(tv, i => AE.game.F[i].out, h1, 4000); }
    ok('DROP throws a meteor at the spot under the moon, and it knocks the friend standing there off the planet', await tv$(i => AE.game.F[i].out && AE.game.F[i].outs === 1 && AE.game.standing.length === 5, h1), JSON.stringify(await tv$(i => [AE.game.F[i].out, AE.game.meteors.length, AE.game.moon.cd], h1)));
    ok('...the moon scores the hit, and the crater leaves glowing moon rocks', await waitFor(tv, m => AE.game.F[m].hits >= 1 && AE.game.rocks.length > 0, M, 5000));
    { const h = H[2]; await tv$(i => AE.game.rockAt(i), h);
      ok('Running over a moon rock grabs it, and the phone counts it', await waitFor(tv, i => AE.game.F[i].rocks >= 1, h, 5000) && await waitFor(phones[h], () => /ROCKS: [1-4]/.test(document.getElementById('pmsg').textContent), null, 6000));
      for (let k = 0; k < 8 && !(await tv$(i => AE.game.F[i].shield, h)); k++) { const r0 = await tv$(i => { AE.game.rockAt(i); return AE.game.F[i].rocks; }, h); await waitFor(tv, ([i, r]) => AE.game.F[i].shield || AE.game.F[i].rocks > r, [h, r0], 2500); }
      ok('Four rocks make a SHIELD, and the phone says so', await tv$(i => AE.game.F[i].shield, h) && await waitFor(phones[h], () => /YOU HAVE A SHIELD/.test(document.getElementById('pmsg').textContent), null, 6000));
      await tv.screenshot({ path: 'tests/out/tv-orbit-shield.png' });
      await tv$(i => { AE.game.F[i].safe = 0; AE.game.dropOn(i); }, h);
      ok('A hit pops the shield and its friend stays on the planet', await waitFor(tv, i => !AE.game.F[i].shield && !AE.game.F[i].out, h, 5000), JSON.stringify(await tv$(i => [AE.game.F[i].shield, AE.game.F[i].out], h))); }
    // off the planet there is still something to do: aim the ring, throw pebbles
    { const v = H[4]; ok('Knocked off, the phone gets PEBBLE', await waitFor(phones[h1], () => /PEBBLE/.test(document.querySelector('.bigb[data-i="0"]')?.textContent || ''), null, 8000));
      for (let k = 0; k < 4 && !(await tv$(i => AE.game.F[i].out, v)); k++) { await tv$(([a, b]) => { const G = AE.game; G.F[b].safe = 0; G.F[b].shield = false; G.aimAt(b); G.moon.cd = 9; G.aimPebble(a, b); }, [h1, v]); await tv.waitForTimeout(100); await tapB(phones[h1], 0, 130 + k); await waitFor(tv, i => AE.game.F[i].out, v, 3500); }
      ok('...and a PEBBLE knocks another friend off', await tv$(i => AE.game.F[i].out, v), JSON.stringify(await tv$(([a, b]) => [AE.game.F[a].pcd, AE.game.F[b].out], [h1, v]))); }
    { const h = H[3]; await tv$(i => { AE.game.F[i].dcd = 0; AE.game.F[i].stun = 0; }, h);
      for (let k = 0; k < 3 && !(await tv$(i => AE.game.F[i].dcd > 0, h)); k++) { await tapB(phones[h], 0, 120 + k); await waitFor(tv, i => AE.game.F[i].dcd > 0, h, 2000); }
      ok('DIVE dashes', await tv$(i => AE.game.F[i].dcd > 0, h)); }
    await tv.screenshot({ path: 'tests/out/tv-orbit.png' }); await phones[M].screenshot({ path: 'tests/out/phone-orbit.png' });
    { const sm = await smallText(); ok("ORBIT's words on the TV read from the couch: none under 13 px", !sm.length, JSON.stringify(sm)); }
    ok('ORBIT draws in under 150 draw calls', (await draws()) < 150, await draws());
    await tv$(() => { AE.game.moon.scd = 0; });
    for (let k = 0; k < 3 && (await tv$(() => AE.game.meteors.length)) < 4; k++) { await tapB(phones[M], 1, 125 + k); await waitFor(tv, () => AE.game.meteors.length >= 4, null, 2000); }
    ok('SHOWER throws a handful of small meteors', (await tv$(() => AE.game.meteors.length)) >= 4 || (await tv$(() => AE.game.moon.scd > 0)));
    // out of time it is a FULL MOON: no more rocks to grab, and it rains until one is left
    const st = await tv$(() => { const G = AE.game; G.rockAt(G.standing[0]); G.toFull(); return [...G.standing]; });
    ok('When the clock runs out it is a FULL MOON, and the moon rocks are gone', await waitFor(tv, () => AE.game.full && AE.game.rocks.length === 0 && document.querySelector('.or-full.on'), null, 6000));
    ok('...and rocks rain out of the sky by themselves', await waitFor(tv, () => AE.game.meteors.length > 0 || AE.game.standing.length <= 1 || AE.game.phase !== 'play', null, 8000));
    await tv$(() => { const G = AE.game; while (G.phase === 'play' && G.standing.length > 1) G.knock(G.standing[G.standing.length - 1]); });
    ok('One left standing: the round is over, then the drinks card', await waitFor(tv, () => AE.state === 'drinks' && !!AE.card, null, 30000));
    { const r = await tv$(() => AE.card.rows.map(r => [r.take, r.give, !!r.win])), up = H.filter(i => r[i][0] === 0);
      ok('Everyone knocked off drinks 1; the last one standing drinks nothing and wins', r[h1][0] === 1 && up.length === 1 && st.includes(up[0]) && r[up[0]][2] && r[up[0]][1] === 2, JSON.stringify(r)); } }
  }
  // ================= MINI GOLF CHAOS =================
  if (section('minigolf')) {
  await tally();
  await play('minigolf');
  ok('MINI GOLF CHAOS starts: seven balls on the tee of THE WINDMILL', await waitFor(tv, () => AE.state === 'game' && AE.game.def.id === 'minigolf' && AE.game.S.balls.length === 7 && AE.game.S.H.id === 'windmill' && AE.game.phase === 'play', null, 20000));
  ok('Every phone gets a stick and PUTT', (await Promise.all(phones.map(p => waitFor(p, () => /PUTT/.test(document.querySelector('.bigb[data-i="0"]')?.textContent || ''), null, 8000)))).every(Boolean));
  ok('MINI GOLF CHAOS draws in under 150 draw calls', (await draws()) < 150, await draws());
  { const za = await phones[1].locator('#zl').boundingBox(), ax = za.x + za.width / 2, ay = za.y + za.height / 2, a0 = await tv$(() => AE.game.Cs[1].ang);
    await phones[1].mouse.move(ax, ay); await phones[1].mouse.down(); await phones[1].mouse.move(ax, ay + 60, { steps: 4 });
    ok('The stick turns the aim', await waitFor(tv, a => Math.abs(Math.atan2(Math.sin(AE.game.Cs[1].ang - a), Math.cos(AE.game.Cs[1].ang - a))) > 0.5, a0, 6000)); await phones[1].mouse.up(); }
  { const b = phones[2].locator('.bigb[data-i="0"]'); await b.dispatchEvent('pointerdown', { pointerId: 140, pointerType: 'touch', bubbles: true });
    ok('Holding PUTT winds up the shot (the arrow grows)', await waitFor(tv, () => AE.game.Cs[2].charge >= 0 && AE.game.Cs[2].pow > 0.08, null, 6000));
    await tv.screenshot({ path: 'tests/out/tv-minigolf.png' });
    ok('...and dots on the grass show the way it will roll', await waitFor(tv, () => AE.game.Cs[2].dn > 0, null, 6000));
    // (the arrow swings up and down while PUTT is held, once every 2.5 s; the test lets go on the way up)
    const rising = () => waitFor(tv, () => { const c = AE.game.Cs[2], u = c.charge >= 0 ? (c.charge / 1.25) % 2 : -1; return u > 0.25 && u < 0.7; }, null, 8000);
    let putted = false, tries = 0;
    for (let k = 0; k < 3 && !putted; k++) {
      if (k) await b.dispatchEvent('pointerdown', { pointerId: 140, pointerType: 'touch', bubbles: true });
      tries++; await rising();
      await phones[2].evaluate(() => dispatchEvent(new PointerEvent('pointerup', { pointerId: 140, pointerType: 'touch', bubbles: true })));
      putted = await waitFor(tv, () => AE.game.S.balls[2].strokes >= 1, null, k < 2 ? 2500 : 6000);
    }
    ok('...and letting go hits it', putted, (await tv$(() => AE.game.S.balls[2].strokes)) + ' stroke, try ' + tries); }
  await tv$(() => { const G = AE.game; G.place(3, -2.2, 1.25); G.place(4, -2.2, 0.25); G.shoot(4, Math.PI / 2, 0.5); });
  ok('Knock a friend into the pond: it costs them a stroke and you get the blame', await waitFor(tv, () => AE.game.Cs[4].knocks >= 1 && AE.game.Cs[3].dunks >= 1, null, 6000), await tv$(() => [AE.game.Cs[4].knocks, AE.game.Cs[3].dunks]));
  await tv$(() => { const G = AE.game, c = G.S.H.cup; G.place(5, c.x - 1.5, c.z); G.shoot(5, 0, 0.32); });
  ok('A ball in the cup: the phone says so', await waitFor(phones[5], () => /In with|HOLE IN ONE/.test(document.getElementById('pmsg').textContent), null, 8000));
  ok('...and its button turns to GUST: one blow at the friends still out there', await waitFor(phones[5], () => /GUST/.test(document.querySelector('.bigb[data-i="0"]')?.textContent || ''), null, 8000));
  await tv$(() => { const G = AE.game; G.place(6, -6, -3.5); G.Cs[5].ang = 0; });
  await waitFor(tv, () => !AE.game.Cs[5].held, null, 8000); // (the TV has to see the thumb of the last putt come up before a press counts: a frame or two)
  await holdB(phones[5], 0, 141);
  ok('GUST blows a ball that was lying still, once, and the phone goes back to watching', await waitFor(tv, () => AE.game.S.balls[6].x > -5 && AE.game.Cs[5].gust === 0, null, 8000) && await waitFor(phones[5], () => /Watch the others/.test(document.getElementById('scr').textContent), null, 8000), await tv$(() => [AE.game.S.balls[6].x, AE.game.Cs[5].gust]));
  { const par = await tv$(() => AE.game.S.H.par), was = await tv$(() => AE.game.S.balls.map(b => !!b.in));
    await tv$(() => AE.game.endHole());
    ok('Out of time, a ball that is not in the cup costs two over par at best (one nobody hit used to take a 2, so a phone asleep on the tee won)', await waitFor(tv, ([par, was]) => AE.game.Cs.every((c, k) => c.scores[0] != null && (was[k] || c.scores[0] >= par + 2)), [par, was], 6000), await tv$(() => JSON.stringify(AE.game.Cs.map(c => c.scores[0])))); }
  ok('Hole 2 is THE VOLCANO, with its moat of lava', await waitFor(tv, () => AE.state === 'game' && AE.game.S.H.id === 'volcano' && AE.game.phase === 'play', null, 15000));
  await tv$(() => { const G = AE.game; G.place(6, -0.75, 0.6); G.shoot(6, 0, 0.2); });
  ok('Rolling into the lava costs a stroke and puts you back', await waitFor(tv, () => AE.game.Cs[6].dunks >= 1 && AE.game.S.balls[6].strokes >= 2, null, 6000), await tv$(() => [AE.game.Cs[6].dunks, AE.game.S.balls[6].strokes]));
  await tv$(() => AE.game.endHole());
  ok('Hole 3 is THE GATOR', await waitFor(tv, () => AE.state === 'game' && AE.game.S.H.id === 'gator' && AE.game.phase === 'play', null, 15000));
  await tv.waitForTimeout(400); await tv.screenshot({ path: 'tests/out/tv-minigolf-gator.png' });
  { const sm = await smallText(); ok("MINI GOLF CHAOS's words on the TV read from the couch: none under 13 px", !sm.length, JSON.stringify(sm)); }
  ok('THE GATOR draws in under 150 draw calls', (await draws()) < 150, await draws());
  await tv$(() => { const r = window.__mgGeo = []; const seen = new Set(); AE.game.scene.traverse(o => { const g = o.isMesh && o.geometry; if (!g || seen.has(g)) return; seen.add(g); const x = { name: g.type + '<' + (o.parent ? o.parent.type : '') + (o.userData.baked ? '*' : ''), freed: false }; r.push(x); g.addEventListener('dispose', () => { x.freed = true; }); }); });
  await tv$(() => AE.game.endHole());
  ok('After the last hole: the drinks card', await waitFor(tv, () => AE.state === 'drinks' && !!AE.card, null, 20000));
  ok('...and everything the last hole was built from is freed with the game (a piece of it stayed on the graphics card)', await tv$(() => window.__mgGeo.length > 20 && window.__mgGeo.every(x => x.freed)), await tv$(() => JSON.stringify({ n: window.__mgGeo.length, left: window.__mgGeo.filter(x => !x.freed).map(x => x.name).slice(0, 8) })));
  { const r = await tv$(() => AE.card.rows.map(r => [r.take, r.give, !!r.win]));
    ok('Lowest total wins and hands out 2; the blame for the pond is a sip to hand out', r.length === 7 && r.some(x => x[2] && x[1] >= 2) && r[4][1] >= 1, JSON.stringify(r)); }
  }
  // ================= LAST PARACHUTE =================
  if (section('parachute')) {
  await tally();
  await play('parachute');
  ok('LAST PARACHUTE starts: seven flyers in the sky, the chute loose in the middle', await waitFor(tv, () => AE.state === 'game' && AE.game.def.id === 'parachute' && AE.game.F.length === 7 && AE.game.phase === 'play' && AE.game.alt <= 12000, null, 20000), await tv$(() => AE.game && [AE.game.phase, AE.game.who]));
  ok('Every phone gets a stick and GRAB', (await Promise.all(phones.map(p => waitFor(p, () => !!document.getElementById('zl') && /GRAB/.test(document.querySelector('.bigb[data-i="0"]')?.textContent || ''), null, 8000)))).every(Boolean));
  { const x0 = await tv$(() => AE.game.F[0].x), za = await phones[0].locator('#zl').boundingBox(), ax = za.x + za.width / 2, ay = za.y + za.height / 2;
    await phones[0].mouse.move(ax, ay); await phones[0].mouse.down(); await phones[0].mouse.move(ax + 60, ay, { steps: 4 });
    ok('The stick flies a flyer across the sky', await waitFor(tv, x0 => AE.game.F[0].x > x0 + 1.5, x0, 8000), await tv$(() => AE.game.F[0].x)); await phones[0].mouse.up(); }
  // what is drawn is what is grabbed: the middle of a body stands where the rules say its flyer is (it was drawn a body's length off)
  { const off = await tv$(() => { const G = AE.game; return Math.max(...G.F.map(f => { const p = f.ch.body.getWorldPosition(f.ch.root.position.clone()); return Math.hypot(p.x - f.x, p.z - f.z); })); });
    ok('Every flyer is drawn where the rules have them', off < 0.9, off); }
  // the sky is as wide as the TV shows it, corners too
  { const inView = await tv$(() => { const G = AE.game; G.place(6, 16, 8); G.update(1 / 60); const f = G.F[6]; return [f.x, f.z]; });
    ok('There is sky to fly in out to the corners', inView[0] > 14.5 && inView[1] > 7, JSON.stringify(inView)); }
  // the first to touch the loose chute wears it, and their phone's button turns to KICK
  await tv$(() => { const G = AE.game; G.F.forEach((f, i) => G.place(i, -10.8 + i * 3.6, 3)); G.loose(-10.8, 3); });
  ok('Touching the loose chute puts it on: the phone says KICK', await waitFor(tv, () => AE.game.who === 0, null, 5000) && await waitFor(phones[0], () => /KICK/.test(document.querySelector('.bigb[data-i="0"]')?.textContent || ''), null, 8000), await tv$(() => AE.game.who));
  ok('...and everyone else is told to go and get it', await waitFor(phones[3], () => /GET THE PARACHUTE/.test(document.getElementById('pmsg').textContent), null, 6000));
  // GRAB next to the wearer rips it off them
  for (let k = 0; k < 3 && (await tv$(() => AE.game.who)) !== 1; k++) {
    await tv$(() => { const G = AE.game; G.F[0].grace = 0; G.F[1].stun = 0; G.F[1].gcd = 0; G.place(0, 0, 0); G.place(1, 1.0, 0); G.F[1].h = -Math.PI / 2; }); await tv.waitForTimeout(100); // (facing away: GRAB with the stick at rest finds a wearer this close by itself)
    await tapB(phones[1], 0, 130 + k); await waitFor(tv, () => AE.game.who === 1, null, 2500); }
  ok('GRAB up close rips the chute off the wearer', await tv$(() => AE.game.who === 1 && AE.game.F[1].steals === 1), JSON.stringify(await tv$(() => [AE.game.who, AE.game.F[1].steals, AE.game.F[0].x, AE.game.F[1].x])));
  ok('...and the new wearer\'s phone says KICK', await waitFor(phones[1], () => /KICK/.test(document.querySelector('.bigb[data-i="0"]')?.textContent || ''), null, 8000));
  // KICK shoves whoever is close
  for (let k = 0; k < 3 && !(await tv$(() => AE.game.F[2].stun > 0)); k++) {
    await tv$(() => { const G = AE.game; G.F[1].kcd = 0; G.F[1].stun = 0; G.F[2].grace = 0; G.place(1, 0, 0); G.place(2, -1.6, 0); }); await tv.waitForTimeout(100);
    await tapB(phones[1], 0, 140 + k); await waitFor(tv, () => AE.game.F[2].stun > 0, null, 2500); }
  ok('KICK shoves a chaser away and stuns them', await tv$(() => AE.game.F[2].stun > 0 || AE.game.F[2].x < -2.2), JSON.stringify(await tv$(() => [AE.game.F[2].x, AE.game.F[2].stun, AE.game.F[1].kcd])));
  // a cloud hides whoever is inside it
  await tv$(() => { AE.game.place(5, 8, -4); AE.game.cloudOver(5); });
  ok('A cloud over a flyer hides them and their name', await waitFor(tv, () => AE.game.F[5].cloud && !AE.game.F[5].tag.visible, null, 4000));
  // a wearer who sits in a cloud is given away by the ribbon after a while
  await tv$(() => { const G = AE.game; G.give(5); G.F[5].grace = 99; G.F[5].hid = 2.3; });
  ok('A wearer who hides in a cloud too long is told the ribbon shows', await waitFor(phones[5], () => /RIBBON/.test(document.getElementById('pmsg').textContent), null, 8000), await tv$(() => [AE.game.who, AE.game.F[5].hid, AE.game.F[5].cloud]));
  // geese knock the chute loose
  await tv$(() => { const G = AE.game; G.place(1, -6, 4); G.give(1); G.F[1].grace = 99; G.F[1].stun = 0; G.bird(1); });
  ok('A goose knocks the chute off the wearer: it is loose', await waitFor(tv, () => AE.game.F[1].birds >= 1 && AE.game.who !== 1, null, 6000), JSON.stringify(await tv$(() => [AE.game.who, AE.game.F[1].birds, !!AE.game.flock])));
  await tv.screenshot({ path: 'tests/out/tv-parachute.png' }); await phones[1].screenshot({ path: 'tests/out/phone-parachute.png' });
  ok('LAST PARACHUTE draws in under 150 draw calls', (await draws()) < 150, await draws());
  // a phone that goes quiet while wearing the chute loses it, so a seat that never answers does not land by doing nothing
  await tv$(() => { const G = AE.game; G.F.forEach((f, i) => G.place(i, -10.8 + i * 3.6, -3)); G.give(3); AE.seats.list[3].on = false; });
  ok('A wearer whose phone went quiet loses the chute', await waitFor(tv, () => AE.game.who !== 3, null, 6000));
  await tv$(() => { AE.seats.list[3].on = true; const G = AE.game; G.give(4); G.F[4].grace = 99; G.skip(); });
  ok('At 1,000 feet the wearer pulls and lands', await waitFor(tv, () => AE.game.phase === 'land' && AE.game.F[4].landed === 1, null, 8000), await tv$(() => AE.game && [AE.game.phase, AE.game.who, AE.game.alt]));
  ok('The picture goes down to the field: the wearer lands on the X, the rest are in the pond', await waitFor(tv, () => { const G = AE.game; return (AE.state === 'game' && G.field && G.F.every(f => f.wet)) || AE.state === 'drinks'; }, null, 20000));
  ok('The jump ends, then the drinks card', await waitFor(tv, () => AE.state === 'drinks' && !!AE.card, null, 30000));
  { const r = await tv$(() => AE.card.rows.map(r => [r.take, r.give, !!r.win])); ok('The lander hands out 2 and drinks nothing; everyone else drinks 1', r[4][0] === 0 && r[4][1] === 2 && r[4][2] && r.every((x, i) => i === 4 || (x[0] === 1 && !x[2])), JSON.stringify(r)); }
  }
  // ================= SHAPE UP =================
  if (section('shapeup')) {
  await tally();
  await play('shapeup');
  ok('SHAPE UP starts: seven contestants on the stage, a lane each, all dry', await waitFor(tv, () => AE.state === 'game' && AE.game.def.id === 'shapeup' && AE.game.C.length === 7 && AE.game.C.every(c => c.st === 'dry') && AE.game.round === 1, null, 20000));
  ok('Every phone gets the four poses', (await Promise.all(phones.map(p => waitFor(p, () => ['reach', 'star', 'squat', 'plane'].every(id => !!document.querySelector(`.opts button[data-id="${id}"]`)), null, 8000)))).every(Boolean));
  // (the show's sign over the arch was cut in half by the top of the TV in every shot)
  ok('The SHAPE UP sign over the arch is all on the screen', await tv$(() => { const g = AE.game, s = g.sign, h = s.geometry.parameters.height, V = s.position.constructor; s.updateMatrixWorld(); const top = new V(0, h / 2, 0).applyMatrix4(s.matrixWorld).project(g.camera), bot = new V(0, -h / 2, 0).applyMatrix4(s.matrixWorld).project(g.camera); return top.y < 0.97 && bot.y < top.y; }),
    await tv$(() => { const g = AE.game, s = g.sign; if (!s) return 'no sign hook'; const h = s.geometry.parameters.height, V = s.position.constructor; return +new V(0, h / 2, 0).applyMatrix4(s.matrixWorld).project(g.camera).y.toFixed(3); }));
  await tapOpt(phones[1], 'star');
  ok('Tapping STAR on the phone strikes the star', await waitFor(tv, () => AE.game.C[1].pose === 1, null, 6000));
  await phones[1].screenshot({ path: 'tests/out/phone-shapeup.png' });
  ok('The four pose buttons fill the phone, each with the picture of its hole', await phones[1].evaluate(() => { const q = [...document.querySelectorAll('.padb')]; return q.length === 4 && q.every(b => b.querySelector('svg path')) && q.reduce((a, b) => a + b.offsetWidth * b.offsetHeight, 0) > innerWidth * innerHeight * 0.5; }));
  { const sm = await smallText(); ok("SHAPE UP's words on the TV read from the couch: none under 13 px", !sm.length, JSON.stringify(sm)); }
  await tapOpt(phones[2], 'squat');
  ok('...and SQUAT gets low', await waitFor(tv, () => AE.game.C[2].pose === 2, null, 6000));
  await tv.waitForTimeout(300);
  await tv$(() => AE.game.wall([1, 1, 1, 1, 1, 1, 1], -4, 6)); // a STAR hole in every lane, close
  ok('SHAPE UP draws in under 150 draw calls', (await draws()) < 150, await draws());
  ok('A wall with a STAR hole: the star goes through, the wrong shapes (and no shape) are swept into the pool', await waitFor(tv, () => { const C = AE.game.C; return C[1].cleared === 1 && C[2].falls === 1 && C[2].st === 'pool' && C[0].st === 'pool'; }, null, 10000), JSON.stringify(await tv$(() => AE.game.C.map(c => [c.st, c.pose, c.cleared]))));
  await tv.screenshot({ path: 'tests/out/tv-shapeup.png' });
  ok('One left dry: the round goes to the star', await waitFor(tv, () => AE.game.rounds.length === 1 && AE.game.C[1].wins === 1, null, 8000));
  ok('Round 2: everyone climbs out of the pool and the phones get the poses back', await waitFor(tv, () => AE.game.round === 2 && AE.game.C.every(c => c.st === 'dry' && c.pose === -1), null, 10000) && await waitFor(phones[2], () => !!document.querySelector('.opts button[data-id="plane"]'), null, 8000));
  await tapOpt(phones[3], 'plane'); await tv$(() => [0, 1, 2, 5, 6].forEach(i => AE.game.setPose(i, 0))); await tv.waitForTimeout(300);
  await tv$(() => AE.game.wall([0, 0, 0, 3, 0, 0, 0], -4, 6)); // phone 4 strikes nothing
  ok('Your own lane\'s hole: the PLANE goes through the PLANE hole, and no pose is swept', await waitFor(tv, () => AE.game.C[3].cleared === 1 && AE.game.C[3].st === 'dry' && AE.game.C[4].st === 'pool' && AE.game.C.filter(c => c.st === 'dry').length === 6, null, 10000), JSON.stringify(await tv$(() => AE.game.C.map(c => [c.st, c.pose, c.cleared]))));
  ok('...and the phone in the pool gets a button for everybody still dry', await waitFor(phones[4], n => document.querySelectorAll('.opts button[data-id^="sp:"]:not([disabled])').length === n, 6, 8000));
  // (from here no wall may end the round while the checks look at it: everybody holds the right pose)
  { const uid = await tv$(() => { const G = AE.game; G.wall([1, 1, 1, 1, 1, 1, 1], -23, 2.5); [0, 1, 2, 3, 5, 6].forEach(i => G.setPose(i, 1)); return G.C[3].seat.uid; });
    await tapOpt(phones[4], 'sp:' + uid);
    ok('SPLASH soaks the one you picked and washes the colour off their hole, and only theirs', await waitFor(tv, () => { const w = AE.game.walls.find(w => !w.hit); return w && w.washed.filter(Boolean).length === 1 && w.washed[3] && AE.game.C[3].wet > 0; }, null, 6000), JSON.stringify(await tv$(() => AE.game.walls.map(w => [w.washed, w.z]))));
    ok('...then the arms rest: the buttons are off for a moment', await waitFor(phones[4], () => !!document.querySelector('.opts button[data-id^="sp:"][disabled]'), null, 3000)); }
  ok('SHUTTERS hide every hole until the wall is close, then drop', await tv$(() => { const G = AE.game; G.wall([1, 1, 1, 1, 1, 1, 1], -16, 5, null, 'shut'); return G.walls[0].shut && G.walls[0].door; }) && await waitFor(tv, () => { const w = AE.game.walls[0]; return w && !w.hit && !w.shut; }, null, 8000) && await waitFor(tv, () => AE.game.C[3].cleared >= 2, null, 8000), JSON.stringify(await tv$(() => AE.game.C.map(c => [c.st, c.pose, c.cleared]))));
  // a pair: 0 and 6 miss the first half, 2 the second. The round is not theirs together, and only the first two were first
  { const r = await tv$(() => { const G = AE.game; [1, 2, 3, 5].forEach(i => G.setPose(i, 1)); [0, 6].forEach(i => G.setPose(i, 3)); G.wall([1, 1, 1, 1, 1, 1, 1], -3, 4, [1, 1, 1, 1, 1, 1, 1]); return G.C.map(c => c.st); });
    ok('A pair: whoever misses the first half is swept by the first half', await waitFor(tv, () => { const G = AE.game; if (G.C[0].falls && G.C[6].falls) { G.setPose(2, 0); return true; } return false; }, null, 6000), JSON.stringify(r));
    ok('...and the second half takes whoever changed for the wrong one', await waitFor(tv, () => AE.game.C[2].falls >= 2 && AE.game.C.filter(c => c.st === 'dry').length === 3, null, 6000), JSON.stringify(await tv$(() => AE.game.C.map(c => [c.st, c.pose, c.falls])))); }
  await tv$(() => AE.game.skip());
  ok('After the last round: the drinks card', await waitFor(tv, () => AE.state === 'drinks' && !!AE.card, null, 20000));
  { const r = await tv$(() => AE.card.rows.map(r => [r.take, r.give, !!r.win]));
    ok('First in the pool drinks each round; the most rounds dry hands out 2', r.length === 7 && r[4][0] >= 2 && r[0][0] >= 1 && r[1][2] && r[1][1] === 2 && !r[3][2], JSON.stringify(r)); }
  }
  // ================= BAD TRIP =================
  if (section('badtrip')) {
  await tally();
  await play('badtrip');
  ok('BAD TRIP starts: one sober sitter, six friends each in their own view of the hallway', await waitFor(tv, () => AE.state === 'game' && AE.game.def.id === 'badtrip' && AE.game.phase === 'play' && AE.game.sitter >= 0 && AE.game.crew.length === 6 && AE.game.views === 6 && document.querySelectorAll('.hud-badtrip .bt-v').length === 6, null, 20000));
  { const sm = await smallText(); ok("BAD TRIP's words on the TV read from the couch: none under 13 px", !sm.length, JSON.stringify(sm)); }
  { const S = await tv$(() => AE.game.sitter), C = await tv$(() => AE.game.crew);
    ok('The sitter\'s phone shows the truth as a map, with FLASH and HOLD IT', await waitFor(phones[S], () => !!document.querySelector('#scr .pmap canvas') && document.querySelector('#scr .pmap canvas').width > 100 && !!document.querySelector('.opts button[data-id="flash"]:not([disabled])') && !!document.querySelector('.opts button[data-id="hold"]:not([disabled])'), null, 8000));
    { const fits = () => phones[S].evaluate(() => { const c = document.querySelector('#scr .pmap canvas').getBoundingClientRect(), a = document.getElementById('scr').getBoundingClientRect(), h = document.querySelector('.opts button[data-id="hold"]').getBoundingClientRect(), W = innerWidth, H = innerHeight, inside = r => r.left >= Math.max(0, a.left) - 1 && r.top >= Math.max(0, a.top) - 1 && r.right <= Math.min(W, a.right) + 1 && r.bottom <= Math.min(H, a.bottom) + 1; return inside(c) && inside(h) && (c.right <= h.left + 1 || c.bottom <= h.top + 1 || h.bottom <= c.top + 1 || h.right <= c.left + 1); }), was = phones[S].viewportSize();
      const flat = await fits(); await phones[S].setViewportSize({ width: 390, height: 664 }); await phones[S].waitForTimeout(400); const up = await phones[S].evaluate(() => !document.body.classList.contains('side')) && await fits(); await phones[S].screenshot({ path: 'tests/out/phone-badtrip-upright.png' });
      await phones[S].locator('#pside').click(); await phones[S].waitForTimeout(400); const turned = await phones[S].evaluate(() => document.body.classList.contains('side')) && await fits(); await phones[S].screenshot({ path: 'tests/out/phone-badtrip-turned.png' }); await phones[S].locator('#pside').click(); // (TURN: the page a quarter turned, for a phone with its rotation locked)
      await phones[S].setViewportSize(was); await phones[S].waitForTimeout(300);
      ok('The whole map and both buttons fit on the phone, on its side, upright and turned, with nothing to scroll', flat && up && turned, JSON.stringify([flat, up, turned])); }
    ok('The friends are dots on the sitter\'s map, one each, with their letter', await waitFor(tv, () => { const d = AE.game.dots; return d && d.length === 6 && d.every(([c, r]) => c >= -0.5 && c <= 6.5 && r >= 0 && r <= 12) && new Set(d.map(x => x[3])).size === 6; }, null, 5000), JSON.stringify(await tv$(() => AE.game.dots)));
    ok('Everyone else gets a stick and TIPTOE', (await Promise.all(C.map(i => waitFor(phones[i], () => !!document.getElementById('zl') && /TIPTOE/.test(document.querySelector('.bigb')?.textContent || ''), null, 8000)))).every(Boolean));
    const stickUp = async (ph, fn, arg, ms = 8000) => { const za = await ph.locator('#zl').boundingBox(), ax = za.x + za.width / 2, ay = za.y + za.height / 2;
      await ph.mouse.move(ax, ay); await ph.mouse.down(); await ph.mouse.move(ax, ay - 60, { steps: 4 }); const r = await waitFor(tv, fn, arg, ms); await ph.mouse.up(); return r; };
    { const a = C[0]; await tv$(i => AE.game.place(i, 0, 3, 0.3), a); const z0 = await tv$(i => AE.game.Fs[i].z, a);
      ok('Up on the stick walks forward down the hallway', await stickUp(phones[a], ([i, z0]) => AE.game.Fs[i].z < z0 - 1.2 || AE.game.Fs[i].falls > 0, [a, z0])); }
    { const b = C[1], h = await tv$(() => AE.game.holes()[0]);
      await tv$(([i, h]) => AE.game.place(i, h[0], h[1]), [b, h]);
      ok('Standing on a real hole (whatever the TV draws there) falls through the floor', await waitFor(tv, i => AE.game.Fs[i].falls === 1, b, 5000), await tv$(i => [AE.game.Fs[i].falls, AE.game.phase], b));
      ok('...and wakes up back where that stretch of hallway starts', await waitFor(tv, i => { const f = AE.game.Fs[i]; return f.fall <= 0 && Math.abs(f.z - f.cp.z) < 0.6 && Math.abs(f.x - f.cp.x) < 0.6; }, b, 6000)); }
    { const t = C[2], h = await tv$(() => AE.game.holes().find(([r, c]) => r > 2 && AE.game.T[r - 1][c] === 0 && !AE.game.holes().some(([r2, c2]) => r2 === r - 1 && c2 === c)));
      if (h) {
        await tv$(([i, h]) => AE.game.place(i, h[0] - 1, h[1]), [t, h]);
        await phones[t].locator('.bigb[data-i="0"]').dispatchEvent('pointerdown', { pointerId: 31, pointerType: 'touch', bubbles: true });
        await stickUp(phones[t], ([i, h]) => AE.game.Fs[i].z < AE.game.zOf(h[0]) + 1.35 || AE.game.Fs[i].falls > 0, [t, h], 6000);
        await tv.waitForTimeout(700);
        ok('Holding TIPTOE stops at the edge of a hole instead of falling in', await tv$(i => AE.game.Fs[i].falls === 0, t), await tv$(([i, h]) => [AE.game.Fs[i].falls, AE.game.Fs[i].z, AE.game.zOf(h[0])], [t, h]));
        await phones[t].evaluate(() => dispatchEvent(new PointerEvent('pointerup', { pointerId: 31, pointerType: 'touch', bubbles: true })));
      } else ok('Holding TIPTOE stops at the edge of a hole instead of falling in (no hole with floor before it on this seed)', true); }
    await tapOpt(phones[S], 'flash');
    ok('FLASH shows the truth on the TV for a moment, once fewer left', await waitFor(tv, () => AE.game.flashT > 0 && AE.game.flashes === 1, null, 5000) && await waitFor(phones[S], () => /FLASH \(1\)/.test(document.getElementById('scr').textContent), null, 5000));
    await tapOpt(phones[S], 'hold');
    ok('HOLD IT freezes everybody, and the TV yells it', await waitFor(tv, () => AE.game.holdT > 0 && AE.game.holds === 1 && document.querySelector('.hud-badtrip .bt-stop.on'), null, 5000));
    await tv.waitForTimeout(1700);
    { const e = C[3], ec = await tv$(() => AE.game.exitCol());
      await tv$(([i, c]) => AE.game.place(i, AE.game.NZ - 2, c), [e, ec]);
      ok('Through the real exit door: OUT', await stickUp(phones[e], i => AE.game.Fs[i].out, e, 8000), await tv$(i => [AE.game.Fs[i].z, AE.game.Fs[i].x, AE.game.holdT], e));
      ok('...their phone says so, and their view on the TV now shows what is real', await waitFor(phones[e], () => /YOU GOT OUT/.test(document.getElementById('scr').textContent), null, 6000) && await waitFor(tv, () => document.querySelectorAll('.hud-badtrip .bt-v.out').length === 1, null, 4000));
      await tv.screenshot({ path: 'tests/out/tv-badtrip.png' }); await phones[S].screenshot({ path: 'tests/out/phone-badtrip-sitter.png' });
      ok('...over the shoulder of a friend who is still in there, never at a blank wall', await waitFor(tv, i => { const G = AE.game, k = G.crew.indexOf(i), cam = G.cams[k]; return G.crew.some(j => { const f = G.Fs[j]; return !f.out && Math.abs(f.x - cam.position.x) < 1.5 && cam.position.z > f.z + 0.3 && cam.position.z < f.z + 3.5; }); }, e, 5000));
      { const p = phones[C[4]], z = await p.locator('#zl').boundingBox(), ax = z.x + z.width / 2, ay = z.y + z.height / 2; let worst = 0; await p.mouse.move(ax, ay); await p.mouse.down(); // the view never rolls, shakes or zooms, whatever the stick does
        for (let k = 0; k < 8; k++) { await p.mouse.move(ax + (k % 2 ? 60 : -60), ay - 20); worst = Math.max(worst, await tv.evaluate(() => new Promise(res => { let n = 0, w = 0; const fov = AE.game.cams.map(c => c.fov), tick = () => { AE.game.cams.forEach((c, i) => { w = Math.max(w, Math.abs(c.rotation.z), Math.abs(c.fov - fov[i])); }); ++n < 5 ? requestAnimationFrame(tick) : res(w); }; tick(); }))); }
        await p.mouse.up(); ok('No view ever tilts or zooms by itself', worst === 0, worst); }
      ok('BAD TRIP draws in under 150 draw calls with six views', (await draws()) < 150, await draws());
      await tv$(() => AE.game.skip());
      ok('The trip ends, and the next trip is another universe with another sitter', await waitFor(tv, s => AE.game.trip === 1 && AE.game.phase === 'play' && AE.game.sitter !== s, S, 20000), await tv$(() => [AE.game.trip, AE.game.phase, AE.game.sitter]));
      ok('...the new sitter\'s phone gets the map', await waitFor(phones[await tv$(() => AE.game.sitter)], () => !!document.querySelector('#scr .pmap canvas'), null, 8000));
      await tv$(() => AE.game.skip());
      ok('After the last trip: the drinks card', await waitFor(tv, () => AE.state === 'drinks' && !!AE.card, null, 20000));
      { const r = await tv$(() => AE.card.rows.map(r => [r.take, r.give, !!r.win]));
        ok('The one who got out wins and hands out 2; the friends who never got out drink', r.length === 7 && r[e][2] && r[e][1] >= 2 && r.filter((x, i) => i !== e && i !== S).every(x => x[0] >= 1) && r.every(x => x[0] <= 5), JSON.stringify(r)); } } }
  }
  // ================= STANDOFF =================
  if (section('standoff')) {
  await tally();
  await play('standoff');
  ok('STANDOFF starts: seven in a circle, round 1, time to talk', await waitFor(tv, () => AE.state === 'game' && AE.game.def.id === 'standoff' && AE.game.Cs.length === 7 && AE.game.phase === 'talk' && AE.game.round === 1, null, 20000));
  ok('Every phone lists the six others and DUCK (2 left)', (await Promise.all(phones.map((p, i) => waitFor(p, i => document.querySelectorAll('.opts button[data-id^="s"]').length === 6 && !document.querySelector(`.opts button[data-id="s${i}"]`) && /2 left/.test(document.querySelector('.opts button[data-id="duck"]')?.textContent || ''), i, 8000)))).every(Boolean));
  await phones[0].screenshot({ path: 'tests/out/phone-standoff-pick.png' }).catch(() => { });
  // round 1: two shots at CAZ drop her, BO's shot at EDIE grazes, DEX ducks the one shot at him, GUS freezes
  await tapOpt(phones[0], 's2'); await tapOpt(phones[1], 's2'); await tapOpt(phones[3], 'duck'); await tapOpt(phones[4], 's3'); await tapOpt(phones[5], 's0'); await tapOpt(phones[2], 's1');
  ok('A pick tapped on a phone locks in on the TV, and the poster says LOCKED IN without saying who', await waitFor(tv, () => { const G = AE.game, P = [...document.querySelectorAll('.so-posters .p')]; return G.Cs[0].pick === 2 && G.Cs[1].pick === 2 && G.Cs[3].pick === 'duck' && G.Cs[4].pick === 3 && G.Cs[5].pick === 0 && G.Cs[2].pick === 1 && /LOCKED IN/.test(P[0].textContent) && !/CAZ/.test(P[0].querySelector('.st').textContent); }, null, 8000), JSON.stringify(await tv$(() => AE.game.Cs.map(c => c.pick))));
  await phones[6].evaluate(() => { document.querySelector('.opts').dataset.mark = 'talk'; });
  await tv$(() => AE.game.skip());
  ok('After the talk: DRAW!', await waitFor(tv, () => AE.game.phase === 'draw' && /DRAW/.test(document.querySelector('.so-phase .what').textContent), null, 8000));
  ok("...and it is told in a phone's top bar: its choices stay the ones a thumb is already on its way to (a new screen drops that tap)", await waitFor(phones[6], () => /DRAW/.test(document.getElementById('pmsg').textContent) && document.querySelector('.opts')?.dataset.mark === 'talk', null, 8000));
  await tv.screenshot({ path: 'tests/out/tv-standoff-draw.png' });
  await tv$(() => AE.game.say('Nobody blinks. I measure everybody anyway.')); await tv.waitForTimeout(900); // (his bubble is checked while he talks, as RUSSIAN's Boris is)
  { const sm = await smallText(); ok("STANDOFF's words on the TV read from the couch: none under 13 px", !sm.length, JSON.stringify(sm)); }
  ok('STANDOFF draws in under 150 draw calls', (await draws()) < 150, await draws());
  await tv$(() => AE.game.skip());
  ok('Two shots drop you: CAZ is down', await waitFor(tv, () => { const G = AE.game; if (!(G.phase === 'after' && G.Cs[2].out && G.last.round === 1)) return false; G.hold(30); return true; }, null, 10000), JSON.stringify(await tv$(() => [AE.game.phase, AE.game.last && AE.game.last.hits]))); // (held up while the checks look: it lasts 1.6 s in a test, less than one screenshot takes on GitHub)
  { const r = await tv$(() => { const G = AE.game, L = G.last; return { graze: G.Cs[0].grazes, ducks: G.Cs[3].ducks, miss: L.shots.find(s => s.from === 4).hit, froze: G.Cs[6].miss, drops: [G.Cs[0].drops, G.Cs[1].drops], hour: G.hour, out: G.Cs.filter(c => c.out).length }; });
    ok('One shot only grazes, a duck makes the shot at you miss, no pick is a freeze, and the clock stays put', r.graze === 1 && r.ducks === 1 && r.miss === false && r.froze === 1 && r.drops[0] === 1 && r.drops[1] === 1 && r.hour === 10 && r.out === 1, JSON.stringify(r)); }
  ok('The TV shows who shot whom on the posters', await waitFor(tv, () => /➜ CAZ/.test(document.querySelectorAll('.so-posters .p')[0].textContent) && /DUCKED/.test(document.querySelectorAll('.so-posters .p')[3].textContent), null, 4000));
  ok('Everybody in the round is in the picture, between the clock and the posters', await waitFor(tv, () => { const G = AE.game, V = G.camera.position.constructor, top = document.querySelector('.so-posters').getBoundingClientRect().top / innerHeight; G.camera.updateMatrixWorld(); return G.Cs.every(c => [0.1, c.ch.height].every(y => { const p = new V(c.home.x, y, c.home.z).project(G.camera), h = 0.5 - p.y / 2; return Math.abs(p.x) < 1 && h > 0.08 && h < top; })); }, null, 6000), JSON.stringify(await tv$(() => AE.game.camera.position.toArray().map(x => +x.toFixed(1)))));
  ok("The one who dropped reads on their phone who did it", await waitFor(phones[2], () => /Shot by .+ & .+/.test(document.getElementById('scr').textContent), null, 8000), await phones[2].evaluate(() => document.getElementById('scr').textContent));
  await tv.screenshot({ path: 'tests/out/tv-standoff-bang.png' });
  ok("The grazed one's phone says so", await waitFor(phones[0], () => /Hit once/i.test(document.getElementById('scr').textContent), null, 6000));
  await tv$(() => AE.game.skip());
  ok('Round 2: the one who is down guesses who drops next', await waitFor(tv, () => AE.game.round === 2 && AE.game.phase === 'talk', null, 15000) && await waitFor(phones[2], () => /You are out: guess/i.test(document.getElementById('scr').textContent) && !!document.querySelector('.opts button[data-id="unone"]'), null, 8000));
  await tapOpt(phones[2], 'unone');
  await tv$(() => { const G = AE.game; [[0, 1], [1, 3], [3, 4], [4, 5], [5, 0]].forEach(([a, b]) => G.pick(a, b)); G.skip(); });
  await waitFor(tv, () => AE.game.phase === 'draw', null, 6000); await tv$(() => AE.game.skip());
  ok('Two rounds with no pick and you fall asleep on your feet (out); a right guess from the bench counts', await waitFor(tv, () => AE.game.round === 2 && AE.game.phase === 'after' && AE.game.Cs[6].out && AE.game.Cs[6].slept && AE.game.Cs[2].calls === 1, null, 10000), JSON.stringify(await tv$(() => [AE.game.phase, AE.game.Cs[6].miss, AE.game.Cs[2].call, AE.game.Cs[2].calls])));
  await waitFor(tv, () => AE.game.round === 3 && AE.game.phase === 'talk', null, 15000);
  await tv$(() => { const G = AE.game; G.setHour(11); [[0, 1], [1, 3], [3, 4], [4, 5], [5, 0]].forEach(([a, b]) => G.pick(a, b)); G.skip(); });
  await waitFor(tv, () => AE.game.phase === 'draw', null, 6000); await tv$(() => AE.game.skip());
  ok('A round where nobody drops moves the clock to HIGH NOON: one shot drops you now', await waitFor(tv, () => (AE.game.round === 4 || AE.game.round === 3 && AE.game.phase === 'after') && AE.game.hour === 12 && AE.game.need() === 1 && /ONE SHOT/.test(document.querySelector('.so-rule').textContent), null, 25000), JSON.stringify(await tv$(() => [AE.game.phase, AE.game.hour, AE.game.Cs.map(c => c.out)])));
  ok('...and the phones say so', await waitFor(phones[0], () => /ONE shot and you are out/.test(document.getElementById('scr').textContent), null, 15000));
  await tv$(() => AE.game.dropAllBut([0, 1]));
  ok('Last two standing: the drinks card opens', await waitFor(tv, () => AE.state === 'drinks' && !!AE.card, null, 20000));
  { const r = await tv$(() => AE.card.rows.map(r => [r.take, r.give, !!r.win]));
    ok('The last two hand out 3 or more; the one who fell asleep drinks and does not win; the first one down drinks 3', r[0][2] && r[1][2] && r[0][1] >= 3 && r[1][1] >= 3 && !r[6][2] && r[6][0] >= 2 && r[2][0] >= 3 && r.filter(x => x[2]).length === 2, JSON.stringify(r)); }
  }
  // ================= KAIJU NIGHT =================
  if (section('kaiju')) {
  await tally();
  await play('kaiju');
  ok('KAIJU NIGHT starts: one friend is the giant, six tiny friends in the city, and every one of the seven has their own eyes on the TV', await waitFor(tv, () => AE.state === 'game' && AE.game.def.id === 'kaiju' && AE.game.F.length === 7 && AE.game.giantIdx >= 0 && AE.game.phase === 'play' && AE.game.views.length === 7 && document.querySelectorAll('.kj-p').length === 7 && AE.game.views[0].big, null, 20000));
  { const M = await tv$(() => AE.game.giantIdx), H = [0, 1, 2, 3, 4, 5, 6].filter(i => i !== M);
    ok('The giant\'s phone gets a stick, STOMP and ROAR', await waitFor(phones[M], () => /STOMP/.test(document.querySelector('.bigb[data-i="0"]')?.textContent || '') && /ROAR/.test(document.querySelector('.bigb[data-i="1"]')?.textContent || ''), null, 8000));
    ok('Every tiny friend gets a stick and DIVE', (await Promise.all(H.map(i => waitFor(phones[i], () => /DIVE/.test(document.querySelector('.bigb')?.textContent || ''), null, 8000)))).every(Boolean));
    // everyone tiny waits in an alley while the checks below use one or two of them
    const park = () => tv$(H => { const G = AE.game; H.forEach((i, k) => { const h = G.HIDES[(k * 5) % G.HIDES.length]; G.place(i, h.x, h.z); G.F[i].safe = 0; G.F[i].shake = 0; }); }, H);
    await park();
    { const h = H[0], za = await phones[h].locator('#zl').boundingBox(), ax = za.x + za.width / 2, ay = za.y + za.height / 2;
      await tv$(i => { const G = AE.game, s = G.openSpot(); G.place(i, s.x, s.z); }, h);
      const q0 = await tv$(i => [AE.game.F[i].x, AE.game.F[i].z], h);
      await phones[h].mouse.move(ax, ay); await phones[h].mouse.down(); await phones[h].mouse.move(ax, ay - 60, { steps: 4 });
      ok('A tiny friend\'s stick UP runs them down the street', await waitFor(tv, ([i, q]) => Math.hypot(AE.game.F[i].x - q[0], AE.game.F[i].z - q[1]) > 1, [h, q0], 8000)); await phones[h].mouse.up(); }
    { const g0 = await tv$(() => [AE.game.gi.x, AE.game.gi.z]), za = await phones[M].locator('#zl').boundingBox(), ax = za.x + za.width / 2, ay = za.y + za.height / 2;
      await phones[M].mouse.move(ax, ay); await phones[M].mouse.down(); await tv$(() => { const G = AE.game; G.giantTo(0, 0); G.gi.h = 0; }); const h0 = 0;
      await phones[M].mouse.move(ax, ay); await phones[M].mouse.down(); await phones[M].mouse.move(ax - 60, ay, { steps: 4 });
      ok('The giant\'s stick LEFT turns the giant to its left', await waitFor(tv, h => AE.game.gi.h > h + 0.4, h0, 8000), await tv$(() => AE.game.gi.h));
      await phones[M].mouse.move(ax, ay - 60, { steps: 4 }); const g1 = await tv$(() => [AE.game.gi.x, AE.game.gi.z]);
      ok('...and UP walks it', await waitFor(tv, g => Math.hypot(AE.game.gi.x - g[0], AE.game.gi.z - g[1]) > 2, g1, 8000)); await phones[M].mouse.up(); void g0; }
    // at the edge of town, facing out, it saw a dark plain and towers taller than its eyes hanging in from the top, like a city upside down
    await tv$(() => { const G = AE.game; G.giantTo(50, 0); G.gi.h = Math.PI / 2; });
    ok('At the edge of town the giant looks down on more town, the right way up', await waitFor(tv, () => { const G = AE.game, c = G.views[0].cam; return G.ahead() >= 12 && c.matrixWorld.elements[5] > 0.3; }, null, 5000), await tv$(() => AE.game.ahead()));
    // STOMP in the open street: the foot comes down on the tiny friend standing there
    await park(); const h1 = H[1];
    for (let k = 0; k < 3 && !(await tv$(i => AE.game.F[i].stomped > 0, h1)); k++) {
      await tv$(i => { const G = AE.game, s = G.openSpot(); G.place(i, s.x, s.z); G.F[i].safe = 0; G.ringOn(s.x, s.z); G.gi.cd = 0; }, h1); await tv.waitForTimeout(150);
      await tapB(phones[M], 0, 110 + k); await waitFor(tv, i => AE.game.F[i].stomped > 0, h1, 3000); }
    ok('STOMP leaps a stride ahead and comes down on the tiny friend standing in the ring (red: the open street)', await tv$(i => AE.game.F[i].stomped === 1, h1), JSON.stringify(await tv$(i => [AE.game.F[i].stomped, AE.game.lands, AE.game.gi.cd], h1)));
    ok('...and the giant sees its own boot on the street for a moment after it lands (it was gone the moment it came down)', await tv$(() => AE.game.gi.bootT < 8), await tv$(() => AE.game.gi.bootT));
    ok('...the giant scores it, and the phone says STOMPED', await waitFor(tv, m => AE.game.F[m].stomps >= 1, M, 3000) && await waitFor(phones[h1], () => /STOMPED/.test(document.getElementById('pmsg').textContent), null, 6000));
    // in an alley the foot does not fit: it lands on a roof, and the tiny friend lives
    { const h = H[2], r0 = await tv$(() => AE.game.roofs);
      await tv$(i => { const G = AE.game, s = G.HIDES.find(p => G.coverAt(p.x, p.z) && !G.F.some((f, j) => j !== i && Math.hypot(f.x - p.x, f.z - p.z) < 3)) || G.HIDES[0]; G.place(i, s.x, s.z); G.F[i].safe = 0; G.ringOn(s.x, s.z); G.stompNow(); }, h);
      ok('In an alley the foot lands on a roof (grey ring), and the tiny friend lives', await waitFor(tv, r => AE.game.roofs > r, r0, 4000) && await tv$(i => AE.game.F[i].stomped === 0, h), JSON.stringify(await tv$(i => [AE.game.roofs, AE.game.F[i].stomped], h))); }
    { const h = H[3]; await tv$(i => { AE.game.F[i].dcd = 0; AE.game.F[i].shake = 0; }, h);
      for (let k = 0; k < 3 && !(await tv$(i => AE.game.F[i].dcd > 0, h)); k++) { await tapB(phones[h], 0, 120 + k); await waitFor(tv, i => AE.game.F[i].dcd > 0, h, 2000); }
      ok('DIVE rolls', await tv$(i => AE.game.F[i].dcd > 0, h));
      // the picture itself must not: the owner got sick of a view that spun round with the dive. Watched on every frame of a dive, a footfall and a roar
      await tv$(i => { const G = AE.game, up = G.update, m = window.__roll = { frames: 0, roll: 0, low: 9, i, big: [1e9, -1e9] }; const v = G.views.find(v => v.who === G.F[i]); G.update = dt => { up(dt); m.frames++; for (const w of G.views) m.roll = Math.max(m.roll, Math.abs(w.cam.rotation.z)); m.low = Math.min(m.low, v.cam.position.y); const y = G.views[0].cam.position.y; m.big = [Math.min(m.big[0], y), Math.max(m.big[1], y)]; if (G.F[i].dcd <= 0) m.ready = true; }; }, h);
      await waitFor(tv, () => window.__roll.ready, null, 8000);
      for (let k = 0; k < 3 && (await tv$(() => window.__roll.low)) > 1.2; k++) { await tv$(i => { const f = AE.game.F[i]; f.dcd = 0; f.quake = 1; }, h); await tapB(phones[h], 0, 135 + k); await waitFor(tv, () => window.__roll.low < 1.2, null, 2500); }
      ok('...and the view ducks with it and never tips or spins, in any of the seven pictures', await tv$(() => window.__roll.low < 1.2 && window.__roll.roll === 0 && window.__roll.frames > 5), JSON.stringify(await tv$(() => window.__roll))); }
    { const h = H[4];
      for (let k = 0; k < 3 && !(await tv$(i => AE.game.F[i].shake > 0, h)); k++) {
        await tv$(i => { const G = AE.game, f = G.F[i]; G.giantTo(f.x + 6, f.z); G.gi.rcd = 0; f.flat = 0; f.safe = 0; }, h); await tv.waitForTimeout(100);
        await tapB(phones[M], 1, 125 + k); await waitFor(tv, i => AE.game.F[i].shake > 0, h, 2000); }
      ok('ROAR shakes a tiny friend close by', await tv$(i => AE.game.gi.rcd > 0 && AE.game.gi.roarT < 3, h)); }
    // the biggest picture on the TV went up and down with every leap and every roof the giant walked over: it stays at one height now
    { const b = await tv$(() => { const G = AE.game; window.__roll.big = [1e9, -1e9]; const b = G.B.reduce((a, b) => b.alive && b.h > a.h ? b : a, { h: 0 }); G.ringOn(b.x, b.z); G.gi.daze = 0; G.stompNow(); return [b.h, G.lands]; });
      ok('The giant leaps onto the tallest roof in town and its own picture stays at one height', await waitFor(tv, n => AE.game.lands > n && AE.game.gi.y > 6, b[1], 8000) && await tv$(() => window.__roll.big[1] - window.__roll.big[0] < 2.5), JSON.stringify([b, await tv$(() => [window.__roll.big, AE.game.gi.y])])); }
    // a rocket crate brings people out of the alleys: the first to touch it fires at the giant
    await park();
    { const h = H[5], r0 = await tv$(i => { const G = AE.game, s = G.openSpot(); G.giantTo(-s.x || 30, -s.z || 20); G.dropCrate(s.x, s.z); G.crate.y = 0.1; return G.F[i].rk; }, h);
      ok('A rocket crate lands, and every tiny friend\'s picture says where it is', await waitFor(tv, () => AE.game.crate.on && AE.game.crate.y === 0 && document.querySelectorAll('.kj-p.tiny .sup.on').length >= 5, null, 6000), await tv$(() => document.querySelectorAll('.kj-p.tiny .sup.on').length));
      await tv$(i => { const G = AE.game; G.F[i].flat = 0; G.F[i].shake = 0; G.place(i, G.crate.x, G.crate.z); }, h);
      ok('The first tiny friend to touch it fires the rocket: 2 points, and the giant stands there dazed', await waitFor(tv, ([i, r]) => AE.game.F[i].rk === r + 1 && AE.game.dazed && !AE.game.crate.on, [h, r0], 8000), JSON.stringify(await tv$(i => [AE.game.F[i].rk, AE.game.gi.daze, AE.game.flying], h))); }
    // the giant's phone falls asleep: the giant is played for it, and earns it nothing
    { const n0 = await tv$(m => { const G = AE.game; G.F[m].seat.on = false; G.gi.daze = 0; return [G.gi.x, G.gi.z, G.F[m].stomps]; }, M);
      ok('A giant whose phone is asleep walks on by itself', await waitFor(tv, ([x, z]) => Math.hypot(AE.game.gi.x - x, AE.game.gi.z - z) > 3, n0, 10000));
      await tv$(m => { AE.game.F[m].seat.on = true; }, M); }
    { const sm = await smallText(); ok("KAIJU NIGHT's words on the TV read from the couch: none under 13 px", !sm.length, JSON.stringify(sm)); }
    await tv.screenshot({ path: 'tests/out/tv-kaiju.png' }); await phones[M].screenshot({ path: 'tests/out/phone-kaiju.png' });
    ok('KAIJU NIGHT draws its seven views in under 200 draw calls', (await draws()) < 200, await draws());
    await tv$(() => AE.game.skip());
    ok('The reel ends, then the drinks card', await waitFor(tv, () => AE.state === 'drinks' && !!AE.card, null, 40000));
    { const r = await tv$(() => AE.card.rows.map(r => [r.take, r.give, !!r.win])); ok('The stomped friend drinks, and somebody wins', r[h1][0] >= 1 && r.some(x => x[2]), JSON.stringify(r)); } }
  }
  // ================= ZOMBIE PROM =================
  if (section('zombieprom')) {
  await tally();
  await play('zombieprom');
  ok('ZOMBIE PROM starts: seven at prom, one of them already a zombie', await waitFor(tv, () => AE.state === 'game' && AE.game.def.id === 'zombieprom' && AE.game.Cs.length === 7 && AE.game.Cs.filter(c => c.z_).length === 1 && AE.game.phase === 'play', null, 20000));
  { const Z = await tv$(() => AE.game.firstZ.i), H = [0, 1, 2, 3, 4, 5, 6].filter(i => i !== Z);
    ok('The zombie\'s phone gets a stick and BITE', await waitFor(phones[Z], () => !!document.getElementById('zl') && /BITE/.test(document.querySelector('.bigb[data-i="0"]')?.textContent || ''), null, 8000));
    ok('Every human\'s phone gets a stick and SHOVE', (await Promise.all(H.map(i => waitFor(phones[i], () => /SHOVE/.test(document.querySelector('.bigb[data-i="0"]')?.textContent || ''), null, 8000)))).every(Boolean));
    // everyone stands still in the open, well apart, so nobody bumps into anyone by accident
    const spots = [[-8, 6], [-4, 6], [0, 6], [4, 6], [8, 6], [-8, -1], [8, -1]];
    await tv$(([Z, H, sp]) => { const G = AE.game; G.place(Z, 0, -1, 0); H.forEach((i, k) => G.place(i, ...sp[k])); }, [Z, H, spots]);
    { const h = H[0], x0 = await tv$(i => AE.game.Cs[i].x, h), za = await phones[h].locator('#zl').boundingBox(), ax = za.x + za.width / 2, ay = za.y + za.height / 2;
      await phones[h].mouse.move(ax, ay); await phones[h].mouse.down(); await phones[h].mouse.move(ax + 60, ay, { steps: 4 });
      ok('A human\'s stick runs them across the dance floor', await waitFor(tv, ([i, x0]) => AE.game.Cs[i].x > x0 + 1, [h, x0], 8000)); await phones[h].mouse.up();
      await tv$(([i, p]) => AE.game.place(i, ...p), [h, spots[0]]); }
    // a zombie's touch turns a human
    const B1 = H[1]; await tv$(([z, h]) => { const G = AE.game; G.place(z, -2, 2, Math.PI / 2); G.place(h, -1.4, 2); }, [Z, B1]);
    ok('A zombie\'s touch turns a human into a zombie, and the zombie scores', await waitFor(tv, ([z, h]) => AE.game.Cs[h].z_ && AE.game.Cs[z].bites === 1, [Z, B1], 6000));
    ok('...and the bitten friend\'s phone gets BITE', await waitFor(phones[B1], () => /BITE/.test(document.querySelector('.bigb[data-i="0"]')?.textContent || ''), null, 8000));
    ok('The first one bitten is noted for the drinks', await tv$(h => AE.game.firstBit === AE.game.Cs[h], B1));
    await tv$(h => AE.game.place(h, -10, -5), B1);
    // BITE lunges: a human just out of reach gets got
    const B2 = H[2];
    for (let k = 0; k < 3 && !(await tv$(h => AE.game.Cs[h].z_, B2)); k++) {
      await tv$(([z, h]) => { const G = AE.game; G.place(z, -4, 0.5, Math.PI / 2); G.Cs[z].cd = 0; G.place(h, -2.7, 0.5); }, [Z, B2]); await tv.waitForTimeout(100);
      await tapB(phones[Z], 0, 150 + k); await waitFor(tv, h => AE.game.Cs[h].z_, B2, 2500); }
    ok('BITE lunges and gets a human just out of reach', await tv$(h => AE.game.Cs[h].z_, B2), JSON.stringify(await tv$(([z, h]) => { const G = AE.game; return [G.Cs[z].x, G.Cs[h].x, G.Cs[z].cd]; }, [Z, B2])));
    await tv$(h => AE.game.place(h, -10, -3.5), B2);
    // SHOVE knocks a zombie over
    const S = H[3];
    for (let k = 0; k < 3 && !(await tv$(z => AE.game.Cs[z].stun > 0, Z)); k++) {
      await tv$(([s, z]) => { const G = AE.game; G.place(s, 4.2, 0.5, -Math.PI / 2); G.Cs[s].cd = 0; G.place(z, 3.1, 0.5); G.Cs[z].stun = 0; }, [S, Z]); await tv.waitForTimeout(100);
      await tapB(phones[S], 0, 160 + k); await waitFor(tv, z => AE.game.Cs[z].stun > 0, Z, 2000); }
    ok('SHOVE knocks a zombie over', await tv$(([s, z]) => AE.game.Cs[z].stun > 0 && AE.game.Cs[s].shoves >= 1 && !AE.game.Cs[s].z_, [S, Z]), JSON.stringify(await tv$(([s, z]) => { const G = AE.game, a = G.Cs[s], b = G.Cs[z]; return [a.x, a.z, a.h, a.cd, a.shoves, a.z_, b.x, b.z, b.stun]; }, [S, Z])));
    // ...but not again the moment it is up: one friend used to keep a zombie on the floor all round
    ok('Once up again it cannot be shoved over for a moment', await waitFor(tv, z => AE.game.Cs[z].stun <= 0 && AE.game.Cs[z].tough > 0.3, Z, 6000) && await tv$(([s, z]) => { const G = AE.game, c = G.Cs[s]; G.place(z, 3.1, 0.5); G.place(s, 4.2, 0.5, -Math.PI / 2); G.Cs[z].tough = 1; c.cd = 0; const n = c.shoves; G.act(s, 0, 0, true); const hit = c.shoves === n + 1 && G.Cs[z].stun <= 0; G.Cs[z].tough = 0; return hit; }, [S, Z]));
    await tv$(([s, z]) => { const G = AE.game; G.place(s, 4, 6); G.place(z, 0, -1); }, [S, Z]);
    // hiding: walk into the photo booth, hidden from the TV; a BITE at the door after the first two seconds pulls you out
    const Hd = H[4];
    await tv$(i => { const G = AE.game, s = G.hides[0]; s.lock = 0; G.place(i, s.x, s.z + 0.3, Math.PI); }, Hd);
    ok('Stepping into the photo booth hides you (gone from the TV)', await waitFor(tv, i => AE.game.Cs[i].hid === AE.game.hides[0] && !AE.game.Cs[i].ch.root.visible, Hd, 6000));
    ok('...and the phone says where you are hiding', await waitFor(phones[Hd], () => /HIDING IN THE PHOTO BOOTH/.test(document.getElementById('pmsg')?.textContent || document.body.innerText), null, 6000));
    await tv$(([z, i]) => { const G = AE.game, s = G.hides[0]; G.Cs[i].hideT = 3.5; G.place(z, s.x, s.z + 1.1, Math.PI); G.Cs[z].cd = 0; }, [Z, Hd]);
    for (let k = 0; k < 3 && !(await tv$(i => AE.game.Cs[i].z_, Hd)); k++) { await tv$(([z, i]) => { const G = AE.game; G.Cs[z].cd = 0; if (G.Cs[i].hid) G.Cs[i].hideT = 3.5; }, [Z, Hd]); await tapB(phones[Z], 0, 170 + k); await waitFor(tv, i => AE.game.Cs[i].z_, Hd, 2500); }
    ok('A BITE at the door pulls the hider out and turns them', await tv$(([z, i]) => AE.game.Cs[i].z_ && !AE.game.Cs[i].hid && AE.game.Cs[z].bites >= 3, [Z, Hd]), JSON.stringify(await tv$(([z, i]) => [AE.game.Cs[z].bites, AE.game.Cs[i].hid && AE.game.Cs[i].hid.name, AE.game.Cs[i].hideT], [Z, Hd])));
    await tv$(([z, i]) => { const G = AE.game; G.place(i, 10, -5); G.place(z, 0, -1); }, [Z, Hd]);
    // bursting out first knocks over the zombie at the door
    const Bo = H[5];
    await tv$(([z, i]) => { const G = AE.game, s = G.hides[1]; G.hideIn(i, 1); G.place(z, s.x, s.z + 1.0, Math.PI); }, [Z, Bo]);
    { const za = await phones[Bo].locator('#zl').boundingBox(), ax = za.x + za.width / 2, ay = za.y + za.height / 2;
      await phones[Bo].mouse.move(ax, ay); await phones[Bo].mouse.down(); await phones[Bo].mouse.move(ax, ay + 60, { steps: 3 });
      ok('Bursting out of a hiding place knocks over the zombie at the door', await waitFor(tv, ([z, i]) => !AE.game.Cs[i].hid && !AE.game.Cs[i].z_ && AE.game.Cs[z].stun > 0 && AE.game.Cs[i].bursts >= 1, [Z, Bo], 6000)); await phones[Bo].mouse.up(); }
    await tv$(([z, i]) => { const G = AE.game; G.place(i, 8, -1); G.place(z, 0, -1); }, [Z, Bo]);
    // the thumb that walked you in is still down: it must not walk you straight out again (it did, a fifth of a second later)
    { const za = await phones[Bo].locator('#zl').boundingBox(), ax = za.x + za.width / 2, ay = za.y + za.height / 2;
      await tv$(i => { const G = AE.game, s = G.hides[2]; s.lock = 0; G.place(i, s.x - 1.6, s.z, Math.PI / 2); }, Bo);
      await phones[Bo].mouse.move(ax, ay); await phones[Bo].mouse.down(); await phones[Bo].mouse.move(ax + 60, ay, { steps: 3 });
      ok('Walking into a hiding place and holding the stick keeps you hidden', await waitFor(tv, i => AE.game.Cs[i].hid === AE.game.hides[2] && AE.game.Cs[i].hideT < 5.2, Bo, 8000));
      ok('...and the button on that phone now says BURST OUT', await waitFor(phones[Bo], () => /BURST OUT/.test(document.querySelector('.bigb[data-i="0"]')?.textContent || ''), null, 6000));
      await phones[Bo].mouse.up(); await tapB(phones[Bo], 0, 180);
      ok('BURST OUT gets you out, and the button is SHOVE again', await waitFor(tv, i => !AE.game.Cs[i].hid, Bo, 6000) && await waitFor(phones[Bo], () => /SHOVE/.test(document.querySelector('.bigb[data-i="0"]')?.textContent || ''), null, 6000)); }
    await tv$(i => AE.game.place(i, 8, -1), Bo);
    // the prom crown
    const K = H[0];
    await tv$(i => { const G = AE.game, [x, z] = G.dropCrown(); G.place(i, x, z); }, K);
    ok('The PROM CROWN drops, and a human who walks over it wears it', await waitFor(tv, i => AE.game.Cs[i].crown && AE.game.crown.who === AE.game.Cs[i], K, 6000));
    await tv.screenshot({ path: 'tests/out/tv-zombieprom.png' }); await phones[Z].screenshot({ path: 'tests/out/phone-zombieprom.png' });
    ok('ZOMBIE PROM draws in under 150 draw calls', (await draws()) < 150, await draws());
    // a shove knocks the crown off; walking over it puts it back on
    ok('A SHOVE knocks the crown off its wearer', await tv$(([s, k]) => { const G = AE.game; G.place(k, 0, 5); G.Cs[k].tough = 0; G.place(s, -1, 5, Math.PI / 2); G.Cs[s].cd = 0; G.act(s, 0, 0, true); return !G.Cs[k].crown && !G.crown.who && G.crown.on; }, [S, K]));
    await tv$(([s, k]) => { const G = AE.game; G.place(s, 4, 6); G.crown.wait = 0; G.place(k, G.crown.x, G.crown.z); }, [S, K]);
    await waitFor(tv, i => AE.game.Cs[i].crown, K, 6000);
    const pts = await tv$(i => AE.game.Cs[i].pts, K);
    await tv$(() => AE.game.skip());
    ok('The bell: a human still wearing the crown scores double (6)', await waitFor(tv, ([i, p]) => AE.game.phase === 'over' && AE.game.Cs[i].pts === p + 6, [K, pts], 6000));
    ok('Round 2 starts with a different first zombie', await waitFor(tv, z => AE.game.round === 2 && AE.game.phase === 'play' && AE.game.firstZ.i !== z && AE.game.Cs.filter(c => c.z_).length === 1, Z, 15000));
    { const p0 = await tv$(() => { const G = AE.game, z = G.firstZ; G.auto = 0.5; return [z.i, z.x, z.z, z.pts]; });
      ok('A first zombie whose phone is asleep shambles after somebody by itself', await waitFor(tv, ([i, x, z]) => AE.game.Cs[i].auto && Math.hypot(AE.game.Cs[i].x - x, AE.game.Cs[i].z - z) > 1, p0, 10000));
      await tv$(() => { AE.game.auto = 1e6; }); }
    await tv$(() => AE.game.skip());
    ok('After the last round: the drinks card', await waitFor(tv, () => AE.state === 'drinks' && !!AE.card, null, 20000));
    { const r = await tv$(() => AE.card.rows.map(r => [r.take, r.give, !!r.win]));
      ok('The first one bitten drinks; nobody hands out without a wipe; somebody wins', r.length === 7 && r[B1][0] >= 1 && r.every(x => x[1] === 0) && r.some(x => x[2]), JSON.stringify(r)); } }
  }
  // ================= BABYSITTER =================
  if (section('babysitter')) {
  await tally();
  await play('babysitter');
  ok('BABYSITTER starts: one sitter, six babies, five forbidden things', await waitFor(tv, () => AE.state === 'game' && AE.game.def.id === 'babysitter' && !!AE.game.sitter && AE.game.Cs.filter(c => !c.sitter).length === 6 && AE.game.things.length === 5 && AE.game.phase === 'play', null, 20000));
  { const SI = await tv$(() => AE.seats.list.indexOf(AE.game.sitter.seat)), HI = (SI + 1) % 7, HJ = (SI + 2) % 7, scr = ph => ph.evaluate(() => document.getElementById('scr').textContent);
    ok('The sitter gets GRAB; every baby gets SCREAM', await waitFor(phones[SI], () => /GRAB/.test(document.getElementById('scr').textContent), null, 8000) && (await Promise.all(phones.map((p, i) => i === SI ? true : waitFor(p, () => /SCREAM/.test(document.getElementById('scr').textContent), null, 8000)))).every(Boolean));
    await tv$(([i]) => { const G = AE.game; G.place(i, -4, -2.5); G.placeSitter(6, 3); }, [HI]);
    { const x0 = await tv$(i => AE.game.Cs[i].x, HI), za = await phones[HI].locator('#zl').boundingBox(), ax = za.x + za.width / 2, ay = za.y + za.height / 2;
      await phones[HI].mouse.move(ax, ay); await phones[HI].mouse.down(); await phones[HI].mouse.move(ax + 60, ay, { steps: 4 });
      ok('A baby\'s stick crawls', await waitFor(tv, ([i, x]) => AE.game.Cs[i].x > x + 0.8, [HI, x0], 8000)); await phones[HI].mouse.up(); }
    const near = () => tv$(i => { const G = AE.game; G.unfreeze(); G.place(i, 3, -2.2); G.placeSitter(3.7, -2.2); G.sit.cool = 0; }, HI);
    await near(); await tapB(phones[SI], 0, 150);
    if (!await waitFor(tv, i => AE.game.carry === AE.game.Cs[i], HI, 2500)) { await near(); await tapB(phones[SI], 0, 151); } // one retry: a headless frame can miss the tap
    ok('GRAB picks up the baby next to the sitter', await waitFor(tv, i => AE.game.carry === AE.game.Cs[i], HI, 5000), JSON.stringify(await tv$(i => [AE.game.carry && AE.game.carry.i, AE.game.Cs[i].x, AE.game.sit.x], HI)));
    ok('...the baby\'s phone says so, and the sitter\'s says CARRYING', await waitFor(phones[HI], () => /picked up/.test(document.getElementById('scr').textContent), null, 6000) && await waitFor(phones[SI], () => /CARRYING/.test(document.getElementById('scr').textContent), null, 6000));
    await tapB(phones[HI], 0, 152);
    if (!await waitFor(tv, () => AE.game.freeze > 0 || !AE.game.carry, null, 2500)) await tapB(phones[HI], 0, 153);
    ok('SCREAM while held: the sitter freezes and drops the baby', await waitFor(tv, i => !AE.game.carry && AE.game.Cs[i].screams === 2 && AE.game.Cs[i].yells === 1, HI, 5000), JSON.stringify(await tv$(i => [AE.game.Cs[i].screams, AE.game.Cs[i].yells, !!AE.game.carry, AE.game.freeze], HI)));
    await tv$(i => { const G = AE.game; G.unfreeze(); G.place(i, 0.5, 2.6); G.placeSitter(0.5, 2.0); G.grab(); }, HI); // (the pen's front edge is at z 1.55: a sitter this close drops the baby in)
    ok('Carried to the playpen, the baby goes in and the sitter scores', await waitFor(tv, i => AE.game.Cs[i].pen && AE.game.sitter.penned === 1, HI, 6000), JSON.stringify(await tv$(i => [AE.game.Cs[i].pen, AE.game.Cs[i].held, AE.game.sitter.penned, AE.game.sit.x, AE.game.sit.z], HI)));
    ok('...and the baby\'s phone gets CLIMB', await waitFor(phones[HI], () => /CLIMB/.test(document.getElementById('scr').textContent), null, 6000));
    await tv$(() => { AE.game.placeSitter(-7, -4.5); AE.game.odds.climb = 9; });
    for (let k = 0; k < 60 && await tv$(i => AE.game.Cs[i].pen, HI); k++) { const c0 = await tv$(i => AE.game.Cs[i].climb, HI); await tapB(phones[HI], 0, 160 + k); await waitFor(tv, ([i, c]) => !AE.game.Cs[i].pen || AE.game.Cs[i].climb > c, [HI, c0], 1500); }
    ok('Mashing CLIMB gets a baby out of the playpen', await tv$(i => !AE.game.Cs[i].pen && AE.game.Cs[i].jailbreaks === 1, HI), await tv$(i => [AE.game.Cs[i].pen, AE.game.Cs[i].climb, AE.game.Cs[i].jailbreaks], HI));
    ok('...and it has a moment before it can be grabbed again', await tv$(i => { const G = AE.game, c = G.Cs[i]; if (c.pen) return false; G.unfreeze(); G.place(i, 5, 3); G.placeSitter(5.8, 3); c.safe = 1; G.grab(); const kept = !G.carry; c.safe = 0; G.grab(); return kept && G.carry === c; }, HI));
    // the sitter has just been screamed at and hears nothing: a scream would be wasted, so the button wiggles instead
    { const s0 = await tv$(i => { const G = AE.game, c = G.Cs[i]; G.deafen(30); c.wig = 0; return c.screams; }, HI);
      const says = await waitFor(phones[HI], () => /WIGGLE/.test(document.getElementById('scr').textContent), null, 6000);
      for (let k = 0; k < 3 && !(await tv$(i => AE.game.Cs[i].wig > 0 || !AE.game.Cs[i].held, HI)); k++) { await tv$(i => { const G = AE.game; if (!G.carry) { G.place(i, 5, 3); G.placeSitter(5.8, 3); G.grab(); } }, HI); await tapB(phones[HI], 0, 230 + k); await waitFor(tv, i => AE.game.Cs[i].wig > 0, HI, 2500); }
      ok('A baby held by a sitter who cannot hear yet wiggles, and keeps its scream', says && await tv$(([i, s]) => AE.game.Cs[i].wig > 0 && AE.game.Cs[i].screams === s, [HI, s0]), JSON.stringify([says, s0, await tv$(i => [AE.game.Cs[i].wig, AE.game.Cs[i].screams, AE.game.Cs[i].held], HI)])); }
    { const p0 = await tv$(i => { const G = AE.game; G.place(i, 0.5, 2.6); G.placeSitter(0.5, 2.0); G.unfreeze(); const p = [G.sitter.penned, G.sitter.score]; G.grab(); return p; }, HI);
      ok('The same baby in the pen a second time is no second point', await waitFor(tv, ([i, p]) => AE.game.Cs[i].pen && AE.game.sitter.penned === p[0] + 1 && AE.game.sitter.score === p[1], [HI, p0], 6000), JSON.stringify([p0, await tv$(() => [AE.game.sitter.penned, AE.game.sitter.score])])); }
    { const b = await tv$(i => { const G = AE.game, c = G.Cs[i]; G.placeSitter(0, 5); return [[5.6, -5.4], [-7.6, 3.9], [8.5, -0.6]].map(([x, z]) => { G.place(i, x + 0.05, z + 0.05); G.update(1 / 60); G.update(1 / 60); return +Math.hypot(c.x - x, c.z - z).toFixed(2); }); }, HI);
      ok('A baby cannot crawl inside the liquor cabinet, the toilet or the dog bowl', b.every(d => d > 0.5), JSON.stringify(b)); await tv$(i => { AE.game.place(i, 5, 3); }, HI); }
    await tv$(i => { const G = AE.game, t = G.things[0]; G.placeSitter(6, 3); G.place(i, t.x, t.z + 0.4); }, HJ);
    ok('A baby sitting at THE OUTLET fills its bar', await waitFor(tv, () => AE.game.things[0].p > 0.06, null, 6000), await tv$(() => AE.game.things[0].p));
    { const p0 = await tv$(() => { const G = AE.game, t = G.things[0]; G.unfreeze(); G.placeSitter(t.x + 1, t.z + 0.6); return t.p; });
      await tv.waitForTimeout(1200);
      ok('...and the sitter standing guard stops it filling', await tv$(p => { const t = AE.game.things[0]; return t.guard && t.p <= p; }, p0), await tv$(p => [p, AE.game.things[0].p, AE.game.things[0].guard], p0)); }
    ok('The ring on the floor that shows how far they are can be seen from above', await tv$(() => { const t = AE.game.things[0]; t.p = Math.max(t.p, 0.3); AE.game.update(1 / 60); const g = t.fill.geometry, i = g.index.array, p = g.attributes.position, [a, b, c] = i, up = (p.getX(b) - p.getX(a)) * (p.getY(c) - p.getY(a)) - (p.getY(b) - p.getY(a)) * (p.getX(c) - p.getX(a)) > 0; return t.fill.visible && g.drawRange.count > 0 && (up || t.fillM.side === 2); }));
    await tv.screenshot({ path: 'tests/out/tv-babysitter.png' });
    // a scream nobody would hear is kept
    ok('A baby too far away to be heard keeps its scream', await tv$(i => { const G = AE.game, c = G.Cs[i]; G.unfreeze(); G.place(i, -8, 1); G.placeSitter(6, 1); c.screams = 2; const h = G.scream(i); return !h && c.screams === 2 && G.freeze === 0; }, HI));
    // a friend at the bars pulls: the one inside does not press at all
    { const sc = await tv$(([i, j]) => { const G = AE.game; G.odds.climb = 6; G.placeSitter(-8, -4); G.penUp(i); G.place(j, 0, 2.15); return G.Cs[j].score; }, [HI, HJ]);
      ok('A friend standing at the bars pulls a baby out of the playpen, for a point', await waitFor(tv, ([i, j, sc]) => !AE.game.Cs[i].pen && AE.game.Cs[j].score === sc + 1 && AE.game.Cs[j].saves === 1, [HI, HJ, sc], 9000), JSON.stringify(await tv$(([i, j]) => [AE.game.Cs[i].pen, AE.game.Cs[i].climb, AE.game.Cs[j].score, AE.game.Cs[j].saves], [HI, HJ]))); }
    ok('A baby whose phone is asleep earns nothing at the bars or at a thing', await tv$(([i, j]) => { const G = AE.game, c = G.Cs[j], s0 = c.score, t = G.things[1], p0 = t.p; G.odds.climb = 30; G.penUp(i); c.helped.clear(); c.seat.on = false; G.place(j, 0, 2.15); for (let k = 0; k < 30; k++) G.update(1 / 60); const bars = G.Cs[i].climb < 1; G.place(j, t.x, t.z + 0.8); G.placeSitter(-8, -4); for (let k = 0; k < 30; k++) G.update(1 / 60); const idle = t.p <= p0; c.seat.on = true; G.place(j, 5, 2); G.place(i, 5, 3); return bars && idle && c.score === s0; }, [HI, HJ]));
    // what each thing does to the round
    ok('THE OUTLET cuts the power, THE LIQUOR CABINET makes the babies tipsy', await tv$(j => { const G = AE.game; G.calm(); G.fill('outlet', j); G.fill('liquor', j); return G.power > 0 && G.tipsy > 0 && G.phase === 'play'; }, HJ) && await waitFor(tv, () => document.getElementById('ae-hud').classList.contains('dark') && /POWER CUT.*TIPSY/.test(document.querySelector('.hud-babysitter .fx, #ae-hud .fx').textContent), null, 6000));
    ok('THE STAIRS spring the playpen open, THE TOILET floods the floor', await tv$(([i, j]) => { const G = AE.game; G.calm(); G.penUp(i); G.fill('stairs', j); G.fill('toilet', j); return !G.Cs[i].pen && G.latch && G.flood > 0 && G.phase === 'play'; }, [HI, HJ]));
    await tv$(([i, j]) => { const G = AE.game; G.calm(); G.unfreeze(); G.clock = 60; G.place(i, 5, 2.6); G.placeSitter(5.6, 2.6); G.grab(); G.fill('dog', j); }, [HI, HJ]);
    ok('THE DOG BOWL wakes the dog: it licks the sitter, who drops the baby', await waitFor(tv, () => AE.game.lick > 0 && !AE.game.carry, null, 12000), JSON.stringify(await tv$(() => [AE.game.dog.t, AE.game.dog.x, AE.game.dog.z, AE.game.lick, !!AE.game.carry])));
    await tv$(() => { AE.game.calm(); AE.game.unfreeze(); });
    ok('BABYSITTER draws in under 150 draw calls', (await draws()) < 150, await draws());
    await tv$(j => { const G = AE.game; G.fill('outlet', j); G.fill('liquor', j); G.fill('dog'); }, HJ);
    ok('Into three of the five: the babies win the round (bsr=1) and the drinks card opens', await waitFor(tv, () => AE.state === 'drinks' && !!AE.card, null, 20000));
    { const r = await tv$(() => AE.card.rows.map(r => [r.take, r.give, !!r.win]));
      ok('The sitter drinks 3, the top score hands out 2', r[SI][0] >= 3 && r.some(x => x[2] && x[1] === 2) && r[HJ][2], JSON.stringify(r)); } }
  }
  // ================= DR. NOBODY =================
  if (section('nobody')) {
  await tally();
  await play('nobody');
  ok('DR. NOBODY starts: GUS is the patient, six surgeons with tweezers, magnets and plungers, a thing in each of the five holes and three more under them', await waitFor(tv, () => AE.state === 'game' && AE.game.def.id === 'nobody' && AE.game.phase === 'op' && AE.game.patient.seat.name === 'GUS' && AE.game.F.length === 6 && AE.game.F.map(f => f.tool).join() === 'tweezers,magnet,plunger,tweezers,magnet,plunger' && AE.game.items.length === 8 && AE.game.items.every((it, i) => it.state === (i < 5 ? 'in' : 'under')), null, 20000));
  ok('Surgeons\' phones say GRAB; the patient\'s says TWITCH and GROAN', (await Promise.all(phones.slice(0, 6).map(p => waitFor(p, () => /GRAB/.test(document.querySelector('.bigb[data-i="0"]')?.textContent || ''), null, 8000)))).every(Boolean) && await waitFor(phones[6], () => /TWITCH/.test(document.querySelector('.bigb[data-i="0"]')?.textContent || '') && /GROAN/.test(document.querySelector('.bigb[data-i="1"]')?.textContent || ''), null, 8000));
  ok('DR. NOBODY draws in under 150 draw calls', (await draws()) < 150, await draws());
  await tv.screenshot({ path: 'tests/out/tv-nobody.png' });
  { const sm = await smallText(); ok("DR. NOBODY's words on the TV read from the couch: none under 13 px", !sm.length, JSON.stringify(sm)); }
  // every way out lies on bare belly: two of them used to be under the patient's shorts
  ok('No hole runs under the patient\'s shorts', await tv$(() => AE.game.holes.every(h => h.pts.every(p => p[0] + h.w + 0.06 < 2.85))));
  // a real thumb: hold GRAB over a thing the tweezers lift, and the phone's button turns into LET GO; let go and it is put down
  { const k = await tv$(() => { const G = AE.game, k = G.items.findIndex(it => !it.big && it.tool === 'tweezers'); const w = G.where(k); G.place(0, w.x + 0.1, w.z + 0.1); G.left = 300; return k; }); // (a thumb is never dead on: a finger's width off it used to be a BZZT there and then)
    const b = phones[0].locator('.bigb[data-i="0"]'); await b.dispatchEvent('pointerdown', { pointerId: 150, pointerType: 'touch', bubbles: true });
    ok('Holding GRAB on it picks it up', await waitFor(tv, k => AE.game.F[0].held === AE.game.items[k], k, 6000));
    ok('...and the phone\'s button says KEEP HOLDING', await waitFor(phones[0], () => /KEEP HOLDING/.test(document.querySelector('.bigb[data-i="0"]')?.textContent || ''), null, 6000));
    await phones[0].evaluate(() => dispatchEvent(new PointerEvent('pointerup', { pointerId: 150, pointerType: 'touch', bubbles: true })));
    ok('Letting go puts it down where it is, with no BZZT for a grab that was a little off', await waitFor(tv, k => !AE.game.F[0].held && AE.game.items[k].state === 'in' && !AE.game.items[k].by.length, k, 6000) && await tv$(() => AE.game.F[0].zaps === 0)); }
  // the stick moves the tool
  { const x0 = await tv$(() => AE.game.F[3].x), za = await phones[3].locator('#zl').boundingBox(), ax = za.x + za.width / 2, ay = za.y + za.height / 2;
    await phones[3].mouse.move(ax, ay); await phones[3].mouse.down(); await phones[3].mouse.move(ax + 60, ay, { steps: 4 });
    ok('The stick moves the surgeon\'s tool', await waitFor(tv, x0 => AE.game.F[3].x > x0 + 0.3, x0, 6000)); await phones[3].mouse.up(); }
  // carried along the middle of its hole it comes out and flies to the dish (the test is the hand: steer holds the button, place moves the tip)
  { const k = await tv$(() => AE.game.items.findIndex(it => !it.big && it.tool === 'tweezers'));
    // (each move waits for a TV frame, and the carry starts once the tweezers hold it: GitHub's TV draws a few frames a second)
    const out = await tv.evaluate(async k => { const G = AE.game, it = G.items[k], f = 0, step = () => new Promise(r => setTimeout(r, 40));
      const frames = async n => { const f0 = KIT.renderer.info.render.frame; for (let i = 0; i < 200 && KIT.renderer.info.render.frame < f0 + n; i++) await step(); };
      G.steer(f, 0, 0, true);
      for (let i = 0; i < 60 && G.F[f].held !== it; i++) { const w = G.where(k); G.place(f, w.x, w.z); await frames(1); }
      for (let s = 0; s <= G.lenOf(k) + 0.1 && it.state === 'in'; s += 0.03) { const p = G.ptAt(k, s); G.place(f, p.x + 0.35 + G.body.x, p.z + G.body.z); await frames(1); }
      for (let i = 0; i < 40 && it.state === 'in'; i++) await frames(1); G.steer(f, null); return { st: it.state, zaps: G.F[f].zaps, out: G.F[f].out, held: G.F[f].held === it }; }, k);
    ok('Carried along its hole without touching the sides, it comes out', out.st !== 'in' && out.out === 1, JSON.stringify(out)); }
  // touching the side: BZZT, it drops to the bottom of its hole and the heart takes a hit
  { const r = await tv.evaluate(async () => { const G = AE.game, f = 4, k = G.items.findIndex(it => !it.big && it.tool === 'magnet' && it.state === 'in'), it = G.items[k], hp = G.hp; let w = G.where(k); G.place(f, w.x, w.z); G.steer(f, 0, 0, true);
      const step = () => new Promise(r => setTimeout(r, 40)); for (let i = 0; i < 150 && G.F[f].held !== it; i++) { w = G.where(k); G.place(f, w.x, w.z); await step(); } // (the game picks it up on its next frame: on a slow TV that is a while)
      const held = G.F[f].held === it; G.place(f, w.x, w.z + 0.8); // most of a unit sideways in one go: through the wall
      for (let i = 0; i < 150 && !G.F[f].zaps; i++) { await step(); if (!G.F[f].zaps && G.F[f].held === it) G.place(f, w.x, w.z + 0.8); } G.steer(f, null); // (shoved again until a frame has seen it: one shove between two slow frames only scraped)
      return { held, zaps: G.F[f].zaps, hp, now: G.hp, back: Math.hypot(it.lx - it.hole.pts[0][0], it.lz - it.hole.pts[0][1]) < 0.01 }; });
    ok('Slamming into the side is a BZZT: it drops back to the bottom and the heart takes 12', r.held && r.zaps === 1 && r.now === r.hp - 12 && r.back, JSON.stringify(r)); }
  // a scrape: leaning on the side stops the thing there, and is a BZZT only when it goes on
  { const r = await tv.evaluate(async () => { const G = AE.game, f = 3, k = G.items.findIndex(it => !it.big && it.tool === 'tweezers' && it.state === 'in'), it = G.items[k < 0 ? G.items.findIndex(it => !it.big && it.state === 'in') : k], step = () => new Promise(r => setTimeout(r, 30)), z0 = G.F[f].zaps;
      const w = G.where(it.i); G.place(f, w.x, w.z); G.steer(f, 0, 0, true); G.grab(f, it.i); let low = 0;
      for (let i = 0; i < 300 && G.F[f].zaps === z0; i++) { if (G.F[f].held === it) { G.steer(f, 0, 1, true); low = Math.max(low, it.scr); } await step(); }
      G.steer(f, null); return { zaps: G.F[f].zaps - z0, low: +low.toFixed(2) }; });
    ok('Leaning on the side scrapes first, and then it is a BZZT', r.zaps === 1 && r.low > 0, JSON.stringify(r)); }
  // the patient's buttons
  { await phones[6].locator('.bigb[data-i="0"]').dispatchEvent('pointerdown', { pointerId: 151, pointerType: 'touch', bubbles: true });
    await phones[6].evaluate(() => dispatchEvent(new PointerEvent('pointerup', { pointerId: 151, pointerType: 'touch', bubbles: true })));
    ok('The patient taps TWITCH: a warning, then the whole body jumps', await waitFor(tv, () => AE.game.twitches === 2 && AE.game.tell > 0, null, 6000) && await waitFor(tv, () => Math.hypot(AE.game.body.x, AE.game.body.z) > 0.08, null, 6000));
    ok('...and the patient\'s phone counts it down', await waitFor(phones[6], () => /2 left/.test(document.querySelector('.bigb[data-i="0"]')?.textContent || ''), null, 6000));
    await phones[6].locator('.bigb[data-i="1"]').dispatchEvent('pointerdown', { pointerId: 152, pointerType: 'touch', bubbles: true });
    await phones[6].evaluate(() => dispatchEvent(new PointerEvent('pointerup', { pointerId: 152, pointerType: 'touch', bubbles: true })));
    ok('GROAN puts words over the patient\'s head', await waitFor(tv, () => document.querySelector('.hud-nobody .bubble.on')?.textContent.length > 3, null, 6000)); }
  // a surgeon with nothing to pull holds an arm: less of a twitch gets through, and the twitch throws them off
  { const r = await tv.evaluate(async () => { const G = AE.game, f = 1, s = G.spots[1], step = () => new Promise(r => setTimeout(r, 30)); G.steer(f, 0, 0, true);
      for (let i = 0; i < 200 && G.F[f].spot !== 1; i++) { G.place(f, s.x + 0.3 + G.body.x, s.z + G.body.z); await step(); }
      const on = G.F[f].spot === 1 && G.holders() === 1; G.twitch(1, 0); for (let i = 0; i < 300 && G.F[f].spot != null; i++) await step(); G.steer(f, null); return { on, off: G.F[f].spot == null }; });
    ok('A surgeon can hold the patient by an arm, and a twitch throws them off', r.on && r.off, JSON.stringify(r)); }
  // the big one takes two hands: one alone cannot shift it, two together can
  await tv.waitForTimeout(2000); // (the twitch settles first)
  { const r = await tv.evaluate(async () => { const G = AE.game; G.F.forEach(f => { f.idle = 0; }); const k = G.items.findIndex(it => it.big), it = G.items[k], step = () => new Promise(r => setTimeout(r, 40)), frames = async n => { const f0 = KIT.renderer.info.render.frame; for (let i = 0; i < 200 && KIT.renderer.info.render.frame < f0 + n; i++) await step(); };
      let w = G.where(k); G.place(2, w.x, w.z); G.steer(2, 0, 0, true); for (let i = 0; i < 150 && !it.by.includes(G.F[2]); i++) { w = G.where(k); G.place(2, w.x, w.z); await step(); } // (waits for the game's own frames, not the clock: a slow TV is slow)
      const p = G.ptAt(k, 0.3); G.place(2, p.x + 0.35 + G.body.x, p.z + G.body.z); await frames(8);
      const alone = Math.hypot(it.lx - it.hole.pts[0][0], it.lz - it.hole.pts[0][1]), one = it.by.length;
      w = G.where(k); G.place(2, w.x, w.z); G.place(5, w.x, w.z); G.steer(5, 0, 0, true); for (let i = 0; i < 150 && it.by.length < 2; i++) { w = G.where(k); G.place(2, w.x, w.z); G.place(5, w.x, w.z); await step(); }
      for (let i = 0; i < 150 && Math.hypot(it.lx - it.hole.pts[0][0], it.lz - it.hole.pts[0][1]) < 0.25; i++) { G.place(2, p.x + 0.35 + G.body.x, p.z + G.body.z); G.place(5, p.x + 0.35 + G.body.x, p.z + G.body.z); await step(); }
      const both = Math.hypot(it.lx - it.hole.pts[0][0], it.lz - it.hole.pts[0][1]); G.steer(2, null); G.steer(5, null);
      return { one, alone: +alone.toFixed(3), two: it.by.length, both: +both.toFixed(3), zaps: G.F[2].zaps + G.F[5].zaps }; });
    ok('The big thing in the gut does not move for one surgeon, and moves for two', r.one === 1 && r.alone < 0.02 && r.both > 0.15, JSON.stringify(r)); }
  await tv.screenshot({ path: 'tests/out/tv-nobody-2.png' });
  await tv$(() => { const G = AE.game; G.items.forEach((it, k) => { if (it.state === 'in') G.pull(k); }); });
  ok('Everything out, what was under the first ones too: CURED, and the drinks card', await waitFor(tv, () => AE.state === 'drinks' && !!AE.card, null, 20000));
  { const r = await tv$(() => AE.card.rows.map(r => [r.take, r.give, !!r.win]));
    ok('The patient drinks 2, the surgeon who pulled the most hands out 2, the surgeons win', r[6][0] === 2 && !r[6][2] && r[0][1] === 2 && r[0][2], JSON.stringify(r)); }
  }
  // ----- a game that breaks (an error in its own code) must not freeze the night. It used to: the TV stood still on the
  // broken game until somebody found Q on its keyboard, and a game that broke while it started could not be left at all. -----
  if (section('broke')) {
  const toMenu = async () => { if (await tv$(() => AE.state) !== 'menu') { await tally(); await tv$(() => AE.menu()); } return waitFor(tv, () => AE.state === 'menu' && !!AE.picker); };
  await toMenu(); await tv$(() => AE.go('bear')); await waitFor(tv, () => AE.state === 'game' && !!AE.game && AE.game.def.id === 'bear' && AE.game.phase === 'hunt', null, 30000);
  await tv$(() => { const G = AE.game, up = G.update; let n = 0; G.update = dt => { if (n++ === 0) throw new Error('test: one bad frame'); return up(dt); }; });
  await tv.waitForTimeout(1500);
  ok('One bad frame does not stop a game', await tv$(() => AE.state === 'game' && !!AE.game && AE.game.def.id === 'bear'), await tv$(() => AE.state));
  ok('...but it is written down, so a test still sees a game that threw', await tv$(() => Array.isArray(AE.threw) && AE.threw.some(x => x.game === 'bear' && x.where === 'frame' && /one bad frame/.test(x.msg))), await tv$(() => JSON.stringify(AE.threw || null)));
  await tv$(() => { AE.game.update = () => { throw new Error('test: every frame is bad'); }; });
  ok('A game that breaks on every frame is stopped, and the menu is back', await waitFor(tv, () => AE.state === 'menu' && !AE.game, null, 6000), await tv$(() => AE.state + (AE.game ? ', the game still there' : '')));
  ok('The TV says which game broke', await waitFor(tv, () => /BEAR CAMP/.test(document.getElementById('ae-toast').textContent) && /broke/i.test(document.getElementById('ae-toast').textContent), null, 3000), await tv$(() => document.getElementById('ae-toast').textContent));
  { const pk = await tv$(() => AE.seats.list.indexOf(AE.picker));
    ok('...the picker\'s phone has the menu again, and nobody drinks for it', pk >= 0 && await waitFor(phones[pk], () => !!document.querySelector('.opts button[data-id="bear"]'), null, 8000) && await tv$(() => !AE.card)); }
  // a game that breaks before its first frame
  await tv$(async () => { const d = await AE.load('queso'); window.__create = d.create; d.create = () => { throw new Error('test: it will not start'); }; AE.go('queso'); });
  ok('A game that breaks while it starts is stopped too', await waitFor(tv, () => /FLOOR IS QUESO/.test(document.getElementById('ae-toast').textContent), null, 10000) && await tv$(() => AE.state === 'menu' && !AE.game), await tv$(() => AE.state + ' · ' + document.getElementById('ae-toast').textContent));
  await tv$(async () => { (await AE.load('queso')).create = window.__create; });
  ok('The TV keeps a note of what broke, and where', await tv$(() => { const b = AE.broke || []; return b.length === 2 && b[0].game === 'bear' && /every frame is bad/.test(b[0].msg) && b[1].game === 'queso' && b[1].where === 'start'; }), await tv$(() => JSON.stringify((AE.broke || []).map(b => [b.game, b.where, b.msg]))));
  // in a gauntlet the broken game is left out and the next one comes up
  await tv$(() => AE.gauntlet(['bear', 'queso'])); await waitFor(tv, () => AE.state === 'story' && document.getElementById('ae-title').textContent === 'BEAR CAMP');
  { const pk = await tv$(() => AE.seats.list.indexOf(AE.picker)); await waitFor(phones[pk], () => !!document.querySelector('.opts button[data-id="go"]')); await tapOpt(phones[pk], 'go').catch(() => { }); } // (on a slow machine the card may run out first: the game starts either way)
  await waitFor(tv, () => AE.state === 'game' && !!AE.game && AE.game.def.id === 'bear', null, 30000); await tv$(() => { AE.game.update = () => { throw new Error('test: broke in a gauntlet'); }; });
  ok('In a gauntlet a game that breaks is left out: the next game\'s story card comes up', await waitFor(tv, () => AE.state === 'story' && /GAME 2 OF 2/.test(document.getElementById('ae-kick').textContent) && document.getElementById('ae-title').textContent === 'THE FLOOR IS QUESO', null, 10000), await tv$(() => AE.state + ' · ' + document.getElementById('ae-kick').textContent));
  await tv$(() => AE.menu()); await waitFor(tv, () => AE.state === 'menu' && !AE.gaunt);
  // a game that never ends: once it has run far past its time it is stopped the same way (AE.cap: a time in seconds, for the test)
  await toMenu(); await tv$(() => AE.go('bear')); await waitFor(tv, () => AE.state === 'game' && !!AE.game && AE.game.def.id === 'bear', null, 30000);
  ok('A game is given four times its minutes before the TV calls it stuck, and never less than fifteen (BEAR CAMP: fifteen)', await tv$(() => AE.limit === 15 * 60), await tv$(() => AE.limit));
  await tv$(() => { AE.cap = 4; AE.game.update = () => { }; }); // it never ends, and its time is four seconds
  ok('A game that runs far past its time is stopped, and the menu is back', await waitFor(tv, () => AE.state === 'menu' && !AE.game, null, 15000), await tv$(() => AE.state + (AE.game ? ', the game still there' : '')));
  ok('The TV says which game ran too long, and nobody drinks for it', await waitFor(tv, () => /BEAR CAMP/.test(document.getElementById('ae-toast').textContent) && /too long/i.test(document.getElementById('ae-toast').textContent), null, 3000) && await tv$(() => !AE.card), await tv$(() => document.getElementById('ae-toast').textContent));
  ok('...and keeps a note of it, as it does for a game that broke', await tv$(() => { const b = (AE.broke || []).slice(-1)[0]; return !!b && b.game === 'bear' && b.where === 'time'; }), await tv$(() => JSON.stringify((AE.broke || []).slice(-1))));
  await tv$(() => { AE.cap = 0; });
  }

  // ----- RANDOM: game after game, picked for the crew, with no menu in between. It only stops when every phone that
  // is awake has voted to stop. -----
  if (section('random')) {
  const toMenu = async () => { if (await tv$(() => AE.state) !== 'menu') { await tally(); await tv$(() => AE.menu()); } return waitFor(tv, () => AE.state === 'menu' && !!AE.picker); };
  const pkr = () => tv$(() => AE.seats.list.indexOf(AE.picker)), kick = () => tv$(() => document.getElementById('ae-kick').textContent), has = (p, id, ms = 10000) => waitFor(p, id => !!document.querySelector(`.opts button[data-id="${id}"]`), id, ms);
  const endNow = () => tv$(() => { const G = AE.game; G.results = AE.seats.list.map((s, i) => ({ id: s.uid, take: i === 2 ? 1 : 0, give: 0, win: i === 1 })); G.headline = 'ended by the test'; G.done = true; }); // (how each game ends is checked in its own section)
  const votesOnTv = () => tv$(() => (document.body.classList.contains('st-story') ? document.getElementById('ae-go') : document.getElementById('ae-dfoot')).textContent);
  const stay = on => tv$(on => { AE.stay = on; }, on); // the story card and the drinks card wait: on a slow machine they would run out under the test's feet
  await toMenu(); await stay(true); const rp = await pkr();
  ok('The menu offers RANDOM, on the picker\'s phone and on the wall of games', await has(phones[rp], '_random') && await tv$(() => !!document.querySelector('.ae-card[data-g="_random"]')));
  await tv.screenshot({ path: 'tests/out/tv-random-menu.png' });
  await tv$(() => { window.__states = [AE.state]; window.__stT = setInterval(() => { if (window.__states[window.__states.length - 1] !== AE.state) window.__states.push(AE.state); }, 25); });
  await tapOpt(phones[rp], '_random');
  ok('RANDOM goes straight to a story card: game 1, picked for the crew', await waitFor(tv, () => AE.state === 'story' && !!AE.gaunt && AE.gaunt.random === true && /^RANDOM · GAME 1 · /.test(document.getElementById('ae-kick').textContent)), await kick());
  ok('Every phone gets a vote to stop', (await Promise.all(phones.map(p => has(p, '_stop')))).every(Boolean));
  ok('The TV says nobody wants out yet: 0 of 7', await waitFor(tv, () => /0 of 7/.test(document.getElementById('ae-go').textContent), null, 5000), await votesOnTv());
  { const first = await tv$(() => document.getElementById('ae-title').textContent), pk = await pkr(); await has(phones[pk], '_skip'); await tapOpt(phones[pk], '_skip');
    ok('SKIP THIS ONE draws another game, and it is still game 1', await waitFor(tv, f => AE.state === 'story' && document.getElementById('ae-title').textContent !== f && /^RANDOM · GAME 1 · /.test(document.getElementById('ae-kick').textContent), first, 15000), first + ' then ' + await tv$(() => document.getElementById('ae-title').textContent)); }
  // a slip of the thumb: before the first game the one who picked RANDOM can still go back
  { const pk = await pkr();
    ok('Before the first game the picker can still go back to the menu', await has(phones[pk], '_back') && (await tapOpt(phones[pk], '_back'), await waitFor(tv, () => AE.state === 'menu' && !AE.gaunt, null, 8000)), await tv$(() => AE.state)); }
  // a run the test knows: QUESO, then BEAR CAMP from a file that takes its time to arrive (a game nobody has opened yet
  // tonight is fetched when its turn comes), then whatever the draw brings
  await tv$(async () => { const d = await AE.load('bear'); AE.GAMES.push({ id: 'slow', title: 'SLOW BEAR CAMP', color: '#7BD389', tagline: '', tags: ['Test'], load: () => new Promise(r => setTimeout(() => r({ default: { ...d, id: 'slow', title: 'SLOW BEAR CAMP' } }), 900)) }); });
  await tv$(() => AE.random(['queso', 'slow'])); await waitFor(tv, () => AE.state === 'story' && document.getElementById('ae-title').textContent === 'THE FLOOR IS QUESO');
  await tv$(() => { window.__states.length = 0; window.__states.push(AE.state); });
  { const pk = await pkr(); await has(phones[pk], 'go'); await tapOpt(phones[pk], 'go'); }
  await waitFor(tv, () => AE.state === 'game' && !!AE.game && AE.game.def.id === 'queso', null, 30000); await endNow();
  ok('A game of the run ends on its drinks card', await waitFor(tv, () => AE.state === 'drinks' && !!AE.card && AE.card.phase === 'tally', null, 15000));
  ok('...where every phone can vote too', (await Promise.all(phones.map(p => has(p, '_stop')))).every(Boolean));
  ok('The top of a phone no longer says what the game that is over said last', await waitFor(phones[1], () => document.getElementById('pmsg').textContent === '', null, 5000), await phones[1].evaluate(() => document.getElementById('pmsg').textContent));
  await tv$(() => { const iv = setInterval(() => { if (AE.state === 'story') { AE.stay = true; clearInterval(iv); } }, 20); AE.stay = false; }); // the card runs out by itself; the next story card waits again
  ok('The next game comes by itself: game 2, and the menu never showed', await waitFor(tv, () => AE.state === 'story' && /^RANDOM · GAME 2 · /.test(document.getElementById('ae-kick').textContent) && document.getElementById('ae-title').textContent === 'SLOW BEAR CAMP', null, 40000) && !(await tv$(() => window.__states.includes('menu'))), await tv$(() => window.__states.join(' > ')) + ' · ' + await kick());
  ok('...its file took a moment to arrive, and the run still moved on by one game only', await tv$(() => AE.gaunt.i === 1 && AE.gaunt.ids.length === 2), await tv$(() => JSON.stringify([AE.gaunt.i, AE.gaunt.ids])));
  await tv$(() => { AE.GAMES.splice(AE.GAMES.findIndex(g => g.id === 'slow'), 1); }); // (off the menu again: the run has it already)
  { const pk = await pkr();
    ok('Once a game has been played there is no way back for the picker: only the vote stops it', await has(phones[pk], '_skip') && await phones[pk].evaluate(() => !document.querySelector('.opts button[data-id="_back"]'))); }
  // six of seven vote: it goes on. One takes the vote back.
  for (let i = 0; i < 6; i++) { await has(phones[i], '_stop'); await tapOpt(phones[i], '_stop'); await waitFor(tv, n => AE.votes && AE.votes.n === n, i + 1, 6000); }
  ok('Six of seven want out: the TV counts them, and the run goes on', await waitFor(tv, () => /6 of 7/.test(document.getElementById('ae-go').textContent), null, 5000) && await tv$(() => !!AE.gaunt && AE.state === 'story'), await votesOnTv());
  await tv.screenshot({ path: 'tests/out/tv-random-story.png' }); await phones[0].screenshot({ path: 'tests/out/phone-random-voted.png' }); await phones[6].screenshot({ path: 'tests/out/phone-random-vote.png' });
  ok('A phone that voted can take it back', await waitFor(phones[0], () => /TAKE IT BACK/i.test(document.getElementById('scr').textContent), null, 6000) && (await tapOpt(phones[0], '_stop'), await waitFor(tv, () => AE.votes.n === 5 && /5 of 7/.test(document.getElementById('ae-go').textContent), null, 6000)), await votesOnTv());
  await stay(false); await waitFor(tv, () => AE.state === 'game' && !!AE.game && AE.game.def.id === 'slow', null, 60000); // the story card runs out and the game starts by itself
  ok('Nobody pressed START: the game began by itself', await tv$(() => AE.state === 'game' && AE.game.def.id === 'slow'));
  const c6 = phones[6].context(); await phones[6].close(); // GUS never voted, and his phone goes to sleep during the game
  ok('A phone that is asleep is not waited for: 5 of 6', await waitFor(tv, () => AE.seats.list[6].on === false && AE.votes.of === 6 && AE.votes.n === 5, null, 12000), await tv$(() => JSON.stringify(AE.votes)));
  await stay(true); await endNow(); await waitFor(tv, () => AE.state === 'drinks' && !!AE.card && AE.card.phase === 'tally', null, 15000);
  ok('...and the run is still on, with the count on the drinks card', await waitFor(tv, () => !!AE.gaunt && AE.gaunt.random === true && /5 of 6/.test(document.getElementById('ae-dfoot').textContent), null, 5000), await votesOnTv());
  await waitFor(phones[0], () => !/TAKE IT BACK/i.test(document.getElementById('scr').textContent) && !!document.querySelector('.opts button[data-id="_stop"]'), null, 8000); await tapOpt(phones[0], '_stop');
  ok('The last vote, on a drinks card: the card is not cut short, and the TV says the crown is next', await waitFor(tv, () => AE.votes.n === 6 && /6 of 6/.test(document.getElementById('ae-dfoot').textContent) && /crown/i.test(document.getElementById('ae-dfoot').textContent), null, 6000) && await tv$(() => AE.state === 'drinks' && !AE.card.crown && !!AE.gaunt), await votesOnTv());
  await tv.screenshot({ path: 'tests/out/tv-random-drinks.png' }); await phones[1].screenshot({ path: 'tests/out/phone-random-drinks.png' });
  await stay(false);
  ok('Then it stops: the champion of the run', await waitFor(tv, () => AE.state === 'drinks' && !!AE.card && !!AE.card.crown && !AE.gaunt && /Random/i.test(document.getElementById('ae-dh').textContent) && /2 games/.test(document.getElementById('ae-dline').textContent), null, 20000), await tv$(() => AE.state + ' · ' + document.getElementById('ae-dh').textContent + ' · ' + document.getElementById('ae-dline').textContent));
  await waitFor(tv, () => AE.card && AE.card.phase === 'tally', null, 15000);
  { const pk = await pkr(); await has(phones[pk], 'next'); await tapOpt(phones[pk], 'next'); }
  ok('...and then the menu is back', await waitFor(tv, () => AE.state === 'menu' && !AE.gaunt, null, 10000));
  phones[6] = await open('phone7', phoneUrl, {}, c6); await waitFor(tv, () => AE.seats.list[6].on && AE.seats.list[6].name === 'GUS', null, 20000);
  // everyone wants out on a story card: it stops at once (here before a single game was played, so there is no crown)
  await stay(true); await tv$(() => AE.random(['queso'])); await waitFor(tv, () => AE.state === 'story' && !!AE.gaunt && AE.votes.of === 7);
  for (let i = 0; i < 7; i++) { await has(phones[i], '_stop'); await tapOpt(phones[i], '_stop'); if (i < 6) await waitFor(tv, n => AE.votes && AE.votes.n === n, i + 1, 6000); }
  ok('On a story card the last vote stops it at once', await waitFor(tv, () => AE.state === 'menu' && !AE.gaunt, null, 8000) && await tv$(() => /RANDOM/.test(document.getElementById('ae-toast').textContent)), await tv$(() => AE.state + ' · ' + document.getElementById('ae-toast').textContent));
  // a room of bots has nobody to vote, and a phone left awake on the table never will: Q twice on the TV stops the run
  await tv$(() => { clearInterval(window.__stT); AE.random(['queso']); }); await waitFor(tv, () => AE.state === 'story' && !!AE.gaunt);
  await tv.keyboard.press('KeyQ'); await tv.waitForTimeout(300); await tv.keyboard.press('KeyQ');
  ok('Q twice on the TV stops RANDOM between games', await waitFor(tv, () => AE.state === 'menu' && !AE.gaunt, null, 8000), await tv$(() => AE.state));
  await stay(false);
  }

  // ----- between games: READY on every phone on the story card, DONE on the drinks card, SAME AGAIN for the picker, and
  // a short card for a game the crew has played tonight. The clocks are stopped (AE.stay): what moves the night on here is
  // the phones. -----
  if (section('flow')) {
  const toMenu = async () => { if (await tv$(() => AE.state) !== 'menu') { await tally(); await tv$(() => AE.menu()); } return waitFor(tv, () => AE.state === 'menu' && !!AE.picker); };
  const pkr = () => tv$(() => AE.seats.list.indexOf(AE.picker)), has = (p, id, ms = 10000) => waitFor(p, id => !!document.querySelector(`.opts button[data-id="${id}"]`), id, ms);
  const endNow = k => tv$(k => { const G = AE.game; G.results = AE.seats.list.map((s, i) => ({ id: s.uid, take: i === k ? 2 : i === (k + 3) % 7 ? 1 : 0, give: 0, win: i === (k + 1) % 7, note: 'test' })); G.headline = 'ended by the test'; G.done = true; }, k);
  const rdyTv = () => tv$(() => (document.querySelector(document.body.classList.contains('st-story') ? '#ae-rdy' : '#ae-dfoot .ae-rdy') || {}).innerText || '');
  const nth = n => ['', '', 'SECOND', 'THIRD', 'FOURTH', 'FIFTH', 'SIXTH', 'SEVENTH', 'EIGHTH', 'NINTH', 'TENTH'][n] || n + 'TH', times = () => tv$(() => AE.played('queso')); // (RANDOM may have played it already)
  await toMenu(); await tv$(() => { AE.stay = true; window.__fl = [AE.state]; window.__flT = setInterval(() => { if (window.__fl[window.__fl.length - 1] !== AE.state) window.__fl.push(AE.state); }, 25); });
  let pk = await pkr(); const crew = () => phones.filter((_, i) => i !== pk);
  await tapOpt(phones[pk], 'queso'); await waitFor(tv, () => AE.state === 'story' && document.getElementById('ae-title').textContent === 'THE FLOOR IS QUESO');
  ok('On the story card every phone but the picker\'s has READY, and the picker has START', (await Promise.all(crew().map(p => has(p, '_ready')))).every(Boolean) && await has(phones[pk], 'go') && !(await phones[pk].locator('.opts button[data-id="_ready"]').count()));
  ok('...and the TV shows a light for each of the six, all off', await waitFor(tv, () => document.querySelectorAll('#ae-rdy span').length === 6 && !document.querySelector('#ae-rdy span.on'), null, 5000), await rdyTv());
  for (let i = 0; i < 5; i++) await tapOpt(crew()[i], '_ready');
  ok('Five of six READY: five lights on, and the card waits for the sixth', await waitFor(tv, () => document.querySelectorAll('#ae-rdy span.on').length === 5, null, 6000) && (await tv.waitForTimeout(1500), await tv$(() => AE.state === 'story')), await rdyTv());
  ok('...a phone that pressed READY says so', await waitFor(crew()[0], () => /READY ✓/.test(document.getElementById('scr').textContent), null, 6000));
  await tv.screenshot({ path: 'tests/out/tv-story-ready.png' }); await crew()[0].screenshot({ path: 'tests/out/phone-story-ready.png' });
  await tapOpt(crew()[5], '_ready');
  ok('The sixth READY starts the game, with nobody pressing START', await waitFor(tv, () => AE.state === 'game' && !!AE.game && AE.game.def.id === 'queso', null, 8000), await tv$(() => AE.state + ' · ' + document.getElementById('ae-rdy').innerText));
  await endNow(2); await waitFor(tv, () => AE.state === 'drinks' && !!AE.card && AE.card.phase === 'tally', null, 15000);
  pk = await pkr();
  ok('On the drinks card everyone but the picker has DONE; the picker has NEXT and SAME AGAIN', (await Promise.all(crew().map(p => has(p, '_ready')))).every(Boolean) && await has(phones[pk], 'next') && await has(phones[pk], '_again'));
  { const d = [2, 5].find(i => i !== pk), dry = [0, 1, 3, 4, 6].find(i => i !== pk); // (seats 2 and 5 had sips; the one with the most sips tonight picks)
    ok('...and one who has sips to drink is asked if they drank them; a dry one if they are ready for more', await waitFor(phones[d], () => /DRANK IT/.test(document.getElementById('scr').textContent), null, 5000) && await waitFor(phones[dry], () => /READY FOR MORE/.test(document.getElementById('scr').textContent), null, 5000)); }
  for (const p of crew().slice(0, 3)) await tapOpt(p, '_ready');
  await waitFor(tv, () => document.querySelectorAll('#ae-dfoot .ae-rdy span.on').length === 3, null, 6000); await tv.screenshot({ path: 'tests/out/tv-drinks-done.png' });
  for (const p of crew().slice(3)) await tapOpt(p, '_ready');
  ok('Everyone DONE: the card moves on to the menu by itself', await waitFor(tv, () => AE.state === 'menu', null, 8000), await tv$(() => AE.state + ' · ' + document.getElementById('ae-dfoot').innerText));
  pk = await pkr(); await has(phones[pk], 'queso'); let want = nth(await times() + 1) + ' TIME TONIGHT'; await tapOpt(phones[pk], 'queso');
  ok('A game the crew played tonight says so on its card', await waitFor(tv, w => AE.state === 'story' && document.getElementById('ae-again').textContent === w, want, 8000), await tv$(() => document.getElementById('ae-again').textContent) + ' (wanted ' + want + ')');
  await has(phones[pk], 'go'); await tapOpt(phones[pk], 'go'); await waitFor(tv, () => AE.state === 'game' && !!AE.game, null, 15000);
  await endNow(4); await waitFor(tv, () => AE.state === 'drinks' && !!AE.card && AE.card.phase === 'tally', null, 15000);
  await tv$(() => { window.__fl.length = 0; window.__fl.push(AE.state); });
  pk = await pkr(); await has(phones[pk], '_again'); want = nth(await times() + 1) + ' TIME TONIGHT'; await tapOpt(phones[pk], '_again');
  ok('SAME AGAIN goes straight to that game\'s card, and the menu never shows', await waitFor(tv, w => AE.state === 'story' && document.getElementById('ae-title').textContent === 'THE FLOOR IS QUESO' && document.getElementById('ae-again').textContent === w, want, 8000) && !(await tv$(() => window.__fl.includes('menu'))), await tv$(() => window.__fl.join(' > ') + ' · ' + document.getElementById('ae-again').textContent) + ' (wanted ' + want + ')');
  // a phone that falls asleep on the story card is not waited for
  { const q = phones.findIndex((_, i) => i !== pk && i !== 0), cq = phones[q].context();
    for (const [i, p] of phones.entries()) if (i !== pk && i !== q) { await has(p, '_ready'); await tapOpt(p, '_ready'); }
    await waitFor(tv, () => document.querySelectorAll('#ae-rdy span.on').length === 5, null, 6000);
    ok('Five of six READY and the sixth\'s phone falls asleep: the game starts without it', (await phones[q].close(), await waitFor(tv, () => AE.state === 'game' && !!AE.game, null, 10000)), await tv$(() => AE.state + ' · ' + document.getElementById('ae-rdy').innerText));
    phones[q] = await open('phone' + (q + 1), phoneUrl, {}, cq); await waitFor(tv, q => AE.seats.list[q].on, q, 20000); }
  await endNow(5); await waitFor(tv, () => AE.state === 'drinks' && !!AE.card && AE.card.phase === 'tally', null, 15000);
  await tv$(() => { clearInterval(window.__flT); AE.stay = false; });
  }

  // ----- late joiners: a friend's phone leaves for good; between games a new phone takes that seat, builds a body, and plays from the next game -----
  if (section('late')) {
  { const c6 = phones[6].context(); await phones[6].close(); await c6.close(); } // closing the tab says goodbye; a bare context close would take the TV 15 s to notice
  ok('A phone that leaves for good is marked asleep', await waitFor(tv, () => AE.seats.list[6] && AE.seats.list[6].on === false, null, 8000));
  await tv.waitForTimeout(1800); // stale=1500: asleep long enough to give up the seat
  const late = await open('phone9', phoneUrl, devices['iPhone 13']);
  ok('Between games a new phone takes the asleep seat, and the TV says who joined', await waitFor(tv, () => AE.seats.list.length === 7 && !AE.seats.list.some(s => s.name === 'GUS') && AE.seats.list.some(s => s.late) && /joined/.test(document.getElementById('ae-toast').textContent), null, 10000), await tv$(() => AE.seats.list.map(s => s.name + (s.late ? '*' : '')).join()));
  ok('...and its phone gets the body builder', await waitFor(late, () => !!document.querySelector('.frow[data-r="head"]') && !!document.querySelector('[data-go]'), null, 8000));
  await late.locator('#fname').fill('HAL'); await late.locator('[data-go]').click();
  ok('READY: the late joiner waits for the next game', await waitFor(tv, () => AE.seats.list.some(s => s.name === 'HAL' && s.late && s.ready), null, 6000) && await waitFor(late, () => /You're in, HAL/.test(document.getElementById('scr').textContent), null, 6000));
  await tv.screenshot({ path: 'tests/out/tv-latejoin.png' }); await late.screenshot({ path: 'tests/out/phone-latejoin.png' });
  await tv$(() => AE.menu());
  ok('On the menu the late joiner is one of the crew', await waitFor(tv, () => AE.state === 'menu' && AE.seats.list.some(s => s.name === 'HAL' && !s.late), null, 6000) && await waitFor(late, () => /is picking/.test(document.getElementById('scr').textContent), null, 6000));
  }
  // ================= BLUE LIGHTS once more, bots only and two runs: the second run starts over =================
  if (section('twice')) {
  { const tv2 = await open('tv2', `http://127.0.0.1:${PORT}/?nosplash=1&nofs=1&net=local&test=1&mute=1&bots=4&runs=2`);
    await waitFor(tv2, () => window.AE && AE.state === 'lobby' && AE.seats.list.length === 4); await tv2.evaluate(() => AE.go('bluelights'));
    ok('BLUE LIGHTS with two runs: run 1 of 2 starts', await waitFor(tv2, () => AE.state === 'game' && AE.game.def.id === 'bluelights' && AE.game.run === 1 && AE.game.phase === 'run'));
    // four seconds into run 1 the cops get everyone but one; the page notes how run 2 looks the moment its first fence is out
    await tv2.evaluate(() => { const G = AE.game; window.__r2 = null; const t = setInterval(() => { if (AE.game !== G) return clearInterval(t); if (G.run === 2 && G.phase === 'run' && G.obs.length) { window.__r2 = { speed: G.speed, first: Math.min(...G.obs.map(o => o.x)), camX: G.camX, dog: G.dog.on }; clearInterval(t); } }, 20); });
    await waitFor(tv2, () => AE.game.speed > 6.65, null, 12000); await tv2.evaluate(() => { AE.game.R.forEach((p, i) => { if (i) p.px = -20; }); });
    ok('Everyone but one busted ends run 1, and run 2 starts', await waitFor(tv2, () => AE.game && AE.game.run === 2 && AE.game.phase === 'run', null, 12000));
    const r2 = await waitFor(tv2, () => !!window.__r2, null, 4000) ? await tv2.evaluate(() => window.__r2) : null;
    ok('Run 2 starts over: back to jogging pace, and its first fence 24 m down the street (the speed used to carry over, and no fence came for a long while)', !!r2 && r2.speed < 6.3 && Math.abs(r2.first - 24) < 0.5 && !r2.dog, JSON.stringify(r2));
    await tv2.context().close(); }
  }

  // ----- the TV page in a window that is not 16:9: a browser window that is not full screen (its picture shared in a
  // call), a phone on its side sending its picture on to the TV. The menus are sized by the window's width, so in a
  // wide, short window the key hints fell off the bottom, the wall of games covered the crew and the story card ran
  // past its own bottom line. -----
  if (section('fit')) {
  { const sticks = () => { // in the page: what sticks out of the window, or runs into its neighbour
      const H = innerHeight, W = innerWidth, tol = H * 0.015, bad = [], st = (document.body.className.match(/st-(\w+)/) || [])[1];
      const vis = el => { if (!el) return false; const r = el.getBoundingClientRect(), cs = getComputedStyle(el); return r.width > 1 && r.height > 1 && cs.display !== 'none' && cs.visibility !== 'hidden'; };
      const R = el => { const r = el.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; };
      const hit = (a, b, t) => Math.min(a.r, b.r) - Math.max(a.l, b.l) > t && Math.min(a.b, b.b) - Math.max(a.t, b.t) > t;
      const inside = (name, el) => { if (!vis(el)) return; const r = R(el); if (r.b > H + 1 || r.t < -1 || r.r > W + 1 || r.l < -1) bad.push(`${st}: ${name} sticks out of the window (${Math.round(r.l)},${Math.round(r.t)} to ${Math.round(r.r)},${Math.round(r.b)} in ${W}x${H})`); };
      if (st === 'lobby') {
        const kids = [...document.querySelectorAll('#ae-lobby .left > *')].filter(vis), who = document.getElementById('ae-who');
        kids.forEach((k, i) => { const n = k.className || k.id; inside(n, k); if (i && R(k).t < R(kids[i - 1]).b - tol) bad.push(`lobby: ${n} overlaps ${kids[i - 1].className || kids[i - 1].id}`); if (vis(who) && hit(R(k), R(who), 2)) bad.push(`lobby: ${n} runs into the line at the bottom`); });
        if (kids.length < 5) bad.push('lobby: only ' + kids.length + ' parts of the left column found');
      } else if (st === 'menu') {
        const cards = [...document.querySelectorAll('#ae-cards .ae-card')].filter(vis), tops = [...document.querySelectorAll('#ae-tags .ae-chip')].filter(vis).map(c => R(c).t).sort((a, b) => a - b);
        if (cards.length < 40 || tops.length < 7) bad.push(`menu: ${cards.length} tiles and ${tops.length} name tags found`);
        else { const wall = Math.max(...cards.map(c => R(c).b)), mid = tops[tops.length >> 1]; if (wall > mid + tol) bad.push(`menu: the wall of games ends at ${Math.round(wall)}, ${Math.round(wall - mid)} px below the crew's name tags`); }
        inside('the title', document.querySelector('#ae-menu .head'));
      } else if (st === 'story') { // (the line under the card: START on the left, the READY lights on the right, then the time bar)
        const foot = document.querySelector('#ae-story .sfoot'), bar = document.querySelector('#ae-story .bar'), top = vis(foot) ? R(foot).t : vis(bar) ? R(bar).t : H;
        for (const [n, el] of [['the story', document.querySelector('#ae-story .card > div')], ['HOW IT WORKS', document.querySelector('#ae-story .how')]]) { inside(n, el); if (!vis(el)) bad.push('story: no ' + n); else if (R(el).b > top + tol) bad.push(`story: ${n} runs ${Math.round(R(el).b - top)} px into the line with START`); }
        const go = document.getElementById('ae-go'), lights = document.getElementById('ae-rdy');
        inside('the READY lights', lights); if (vis(go) && vis(lights) && hit(R(go), R(lights), 2)) bad.push('story: the READY lights run into the START line');
      } else bad.push('neither line-up, menu nor story card: ' + st);
      return bad;
    };
    // The screen has finished sliding in: nothing that is measured moved over three looks, each two frames and 300 ms
    // after the last. (A fixed wait measured the menu half way in on GitHub's machines, which draw a few frames a second:
    // there the crew's name tags take ten seconds to reach their places.)
    const settled = (p, ms = 45000) => p.evaluate(ms => new Promise(done => {
      const what = { lobby: '#ae-lobby .left > *, #ae-who', menu: '#ae-cards .ae-card, #ae-tags .ae-chip, #ae-menu .head', story: '#ae-story .bar, #ae-story .card > div, #ae-story .how' }[(document.body.className.match(/st-(\w+)/) || [])[1]] || 'body'; // (only what this screen is measured by: the line-up's crew never stands still)
      const boxes = () => [...document.querySelectorAll(what)].flatMap(e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; });
      let last = boxes(), same = 0; const t0 = performance.now();
      const look = () => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(() => {
        const now = boxes(); same = now.length === last.length && now.every((v, i) => Math.abs(v - last[i]) <= 1.5) ? same + 1 : 0; last = now;
        if (same >= 3 || performance.now() - t0 > ms) done(same >= 3); else look();
      }, 300)));
      look();
    }), ms * SLOW);
    for (const [what, file, opts] of [['a wide, short window', 'wide', { viewport: { width: 1720, height: 720 } }], ['a phone on its side, as the big screen', 'phone', devices['iPhone 13 landscape']]]) {
      const p = await open('tv-' + file, `http://127.0.0.1:${PORT}/?nosplash=1&nofs=1&net=local&test=1&mute=1`, opts);
      await waitFor(p, () => window.AE && AE.state === 'lobby'); await p.keyboard.press('KeyK'); for (let i = 0; i < 6; i++) await p.keyboard.press('KeyB'); // the keyboard seat first: it is the captain, so no bot picks a game by itself
      await waitFor(p, () => AE.seats.list.length === 7 && document.querySelectorAll('#ae-q svg').length === 1);
      const bad = [], still = async where => { if (!await settled(p)) bad.push(`${where}: still moving after 45 s`); };
      await still('line-up'); bad.push(...await p.evaluate(sticks)); await p.screenshot({ path: `tests/out/tv-${file}-lineup.png` });
      await p.evaluate(() => AE.menu()); await waitFor(p, () => AE.state === 'menu' && document.querySelectorAll('#ae-tags .ae-chip').length === 7);
      await still('menu'); bad.push(...await p.evaluate(sticks)); await p.screenshot({ path: `tests/out/tv-${file}-menu.png` });
      await p.evaluate(() => AE.story('narc')); await waitFor(p, () => AE.state === 'story');
      await still('story card'); bad.push(...await p.evaluate(sticks)); await p.screenshot({ path: `tests/out/tv-${file}-story.png` });
      ok(`The line-up, the wall of games and the longest story card fit ${what}`, bad.length === 0, bad.join(' | ') || await p.evaluate(() => `laid out ${innerWidth} x ${innerHeight}`));
      await p.context().close(); }
    // Every game's story card in 1280 x 720 (a laptop at 150% on a TV: the tightest 16:9 window there is), with six
    // ten-letter names as READY lights: the longest rules shrink to fit (GETAWAY VAN's ran off the bottom), and nothing
    // runs into the line with START.
    { const p = await open('tv-720', `http://127.0.0.1:${PORT}/?nosplash=1&nofs=1&net=local&test=1&mute=1`, { viewport: { width: 1280, height: 720 } });
      await waitFor(p, () => window.AE && AE.state === 'lobby'); await p.keyboard.press('KeyK'); // (the keyboard seat is the picker: it never presses START by itself)
      await p.addStyleTag({ content: '*, *::before { animation: none !important; transition: none !important; }' }); // (measured at once, not after the slide-in)
      const bad = [], ids = await p.evaluate(() => AE.GAMES.map(g => g.id)), small = [];
      for (const id of ids) {
        await p.evaluate(id => { AE.stay = true; AE.story(id); }, id);
        if (!await waitFor(p, id => AE.state === 'story' && document.getElementById('ae-title').textContent === AE.GAMES.find(g => g.id === id).title, id, 15000)) { bad.push(id + ': no story card'); continue; }
        await p.evaluate(() => { document.getElementById('ae-rdy').innerHTML = '<i>READY</i>' + ['ALEXANDRAS', 'MAXIMILIAN', 'CHRISTOPHE', 'BARTHOLOME', 'GWENDOLYNN', 'FREDERICKA'].map((n, i) => `<span class="${i % 2 ? 'on' : ''}" style="--pc:#FFB020">${n}</span>`).join(''); });
        bad.push(...(await p.evaluate(sticks)).map(b => `${id}: ${b}`));
        const f = await p.evaluate(() => { const c = document.querySelector('#ae-story .card'); return Math.min(+(c.style.getPropertyValue('--sl') || 1), +(c.style.getPropertyValue('--sh') || 1)); }); if (f < 1) small.push(`${id} ${Math.round(f * 100)}%`);
      }
      await p.screenshot({ path: 'tests/out/tv-720-story.png' });
      ok(`Every story card fits 1280 x 720, with six long names as READY lights (${ids.length} cards)`, bad.length === 0, bad.slice(0, 4).join(' | ') || 'shrunk to fit: ' + (small.join(', ') || 'none'));
      await p.context().close(); } }
  }
  // (this TV's window was never covered: a game held for want of a picture would be the TV taking its own slowness for that, and a press made meanwhile is dropped)
  console.log(`      the TV held a game for want of a picture ${await tv$(() => AE.darks).catch(() => '?')} times this night`);
  lap();
  await endChecks();
} catch (e) { ok('Test ran to the end', false, e.message.split('\n').filter(l => l.trim() && !/^\s*-\s*(waiting for|retrying|attempting click|scrolling into|done scrolling|performing click|element is visible, enabled and stable)/.test(l)).slice(0, 8).join(' / ').slice(0, 900)); try { await tv.screenshot({ path: 'tests/out/tv-fail.png' }); } catch { } await endChecks().catch(() => { }); }
finally { await browser.close(); http.close(); peer.kill(); }
const pass = results.filter(Boolean).length;
console.log(`\n${pass}/${results.length} AE checks passed`);
// What a second try has to play: the sections with a failed check and the ones a crash kept from being played. A failure
// outside any section (the seats, an error on a page) leaves the list empty: everything is played again.
// A game that failed is played after the game that was played before it, as it was the first time and as it is on a real
// night: alone it would be the first game of a fresh night, and something the game before left behind would pass.
{ const bad = id => mine(id) && (failedIn.has(id) || !done.has(id)), i0 = id => played.indexOf(id);
  const again = failedIn.has('') ? [] : Object.keys(COST).filter(id => bad(id) || (played.includes(id) && i0(id) + 1 < played.length && failedIn.has(played[i0(id) + 1])));
  writeFileSync('tests/out/again.txt', again.join(',')); if (pass !== results.length) console.log(`to play again: ${again.join(', ') || 'everything'}`); }
process.exit(pass === results.length ? 0 : 1);
