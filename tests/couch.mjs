// ---------- headless test: phones as controllers (couch mode) ----------
// A TV host opens a room and shows a QR code; two phones open pad.html from it, join, and steer and shove
// their characters on the host's screen. Usage: npm test (or node tests/couch.mjs after npm run build).
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { serve } from '../tools/serve.mjs';
const require = createRequire(import.meta.url);
let playwright; try { playwright = require('playwright'); } catch { playwright = await import('playwright'); }
const { chromium, devices } = playwright;

const PORT = 8098, PEER = 9001, Q = `nosplash=1&nofs=1&peerhost=127.0.0.1&peerport=${PEER}&turn=off&test=1`, CODE = 'COUCH';
const SLOW = Math.max(1, +process.env.TEST_SLOW || 1);
mkdirSync('tests/out', { recursive: true });
const peer = spawn(process.execPath, ['tools/peerserver.cjs'], { stdio: 'ignore', env: { ...process.env, PORT: String(PEER) } });
const http = serve('dist', PORT);
await new Promise(r => setTimeout(r, 800));

const results = []; const ok = (name, pass, info = '') => { results.push(pass); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${info ? '  (' + info + ')' : ''}`); };
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];
async function open(name, url, ctxOpts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 960, height: 540 }, ...ctxOpts });
  await ctx.addInitScript(() => { if (!localStorage.getItem('nk-quality')) localStorage.setItem('nk-quality', 'low'); });
  const page = await ctx.newPage(); page.on('pageerror', e => errors.push(`${name}: ${e.message}`));
  await page.goto(url, { timeout: 60000 * SLOW }); return page;
}
const waitFor = async (page, fn, arg, ms = 45000) => { try { await page.waitForFunction(fn, arg, { timeout: ms * SLOW, polling: 200 }); return true; } catch { return false; } };
const phonePos = (host, name) => host.evaluate(n => { const p = [...KIT.net.players.values()].find(p => p.name === n); const P = p && KIT.game.players.get(p.id); return P && P.last ? [P.last.x, P.last.z] : null; }, name);

try {
  const tv = await open('tv', `http://127.0.0.1:${PORT}/?${Q}&autohost=1&name=TV&code=${CODE}`);
  ok('The TV opens a room', await waitFor(tv, c => window.KIT && KIT.net.code === c, CODE));
  ok('The room screen shows a QR code for phones', await waitFor(tv, () => !!document.querySelector('#nk-qrimg svg path')));
  const link = await tv.evaluate(() => KIT.net.padLink());
  ok('The QR code opens pad.html with the room code', /\/pad\.html\?room=COUCH/.test(link), link);
  await tv.screenshot({ path: 'tests/out/couch-tv-lobby.png' });

  // the phones open the QR link (plus the test's local broker settings)
  const phoneUrl = n => `http://127.0.0.1:${PORT}/pad.html?room=${CODE}&autojoin=1&name=${n}&${Q}`;
  const p1 = await open('phone1', phoneUrl('Thumbs'), { ...devices['Pixel 7 landscape'] });
  const p2 = await open('phone2', phoneUrl('Pocket'), { ...devices['iPhone 13'] });
  ok('Both phones join the room as controllers', await waitFor(tv, () => [...KIT.net.players.values()].filter(p => p.pad).length === 2));
  ok('Each phone gets the game\'s buttons', (await Promise.all([p1, p2].map(p => waitFor(p, () => document.querySelectorAll('#pbtns button').length === 3)))).every(Boolean));
  ok('The TV lobby marks them as phones', await waitFor(tv, () => (document.getElementById('nk-list').textContent.match(/phone/g) || []).length === 2));
  await p1.screenshot({ path: 'tests/out/couch-phone.png' });

  // start the match from the TV
  await tv.click('#nk-start', { force: true });
  ok('The match starts with both phone players in it', await waitFor(tv, () => KIT.game.running && [...KIT.game.players.values()].filter(P => P.ch).length === 2));
  await p1.evaluate(() => { window.__snaps = 0; PAD.net.on('hostmsg', m => { if (m.t === 'snap') window.__snaps++; }); });

  // phone 1 holds its left stick forward: drag up from the middle of the left zone
  const before = await phonePos(tv, 'Thumbs');
  const z = await p1.locator('#zl').boundingBox(); const cx = z.x + z.width / 2, cy = z.y + z.height / 2;
  await p1.mouse.move(cx, cy); await p1.mouse.down(); await p1.mouse.move(cx, cy - 60, { steps: 4 });
  const moved = await waitFor(tv, ([n, b]) => { const p = [...KIT.net.players.values()].find(p => p.name === n); const P = p && KIT.game.players.get(p.id); return P && P.last && Math.hypot(P.last.x - b[0], P.last.z - b[1]) > 2; }, ['Thumbs', before]);
  await p1.mouse.up();
  const after = await phonePos(tv, 'Thumbs');
  ok('Holding the phone\'s stick walks its character on the TV', moved, `${before} -> ${after}`);

  // a quick tap on SHOVE is counted even if it is shorter than one packet
  await p2.evaluate(() => { const b = document.querySelector('#pbtns button:nth-child(2)'), o = { bubbles: true, pointerId: 7, pointerType: 'touch' }; b.dispatchEvent(new PointerEvent('pointerdown', o)); b.dispatchEvent(new PointerEvent('pointerup', o)); });
  ok('A quick tap on SHOVE shoves on the TV', await waitFor(tv, () => { const p = [...KIT.net.players.values()].find(p => p.name === 'Pocket'); const s = p && KIT.game.scores[p.id]; return s && s.shoves >= 1; }));
  ok('The phone shows its score from the TV', await waitFor(p2, () => /Score/.test(document.getElementById('pmsg').textContent)));
  ok('Phones are not sent the game\'s snapshots', (await p1.evaluate(() => window.__snaps)) === 0);
  await tv.screenshot({ path: 'tests/out/couch-tv-match.png' });

  // a phone that closes is dropped
  await p2.context().close();
  ok('A phone that leaves is dropped from the match', await waitFor(tv, () => [...KIT.game.players.values()].filter(P => P.ch).length === 1));
  ok('No page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
} catch (e) { ok('Test ran to the end', false, e.message); }
finally { await browser.close(); http.close(); peer.kill(); }
const pass = results.filter(Boolean).length;
console.log(`\n${pass}/${results.length} couch checks passed`);
process.exit(pass === results.length ? 0 : 1);
