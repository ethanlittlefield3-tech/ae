// ---------- headless multi-client test: a full room of 7 on one machine ----------
// Starts a local PeerJS broker and a static server, opens a host and 6 friends in headless Chromium
// (4 on mouse and keyboard, 1 phone with touch, 1 with a fake Xbox controller), checks a full room turns
// an 8th away, starts the match, and checks movement, crates and leaving all sync.
// Usage: npm test  (or: node tests/multiclient.mjs after npm run build). Screenshots land in tests/out/.
// Headless Chromium draws with SwiftShader (software), so expect ~10 fps: judge speed by draw calls, not fps.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { serve } from '../tools/serve.mjs';
const require = createRequire(import.meta.url);
let playwright; try { playwright = require('playwright'); } catch { playwright = await import('playwright'); }
const { chromium, devices } = playwright;

const PORT = 8099, BASE = `http://127.0.0.1:${PORT}/?nosplash=1&nofs=1&peerhost=127.0.0.1&peerport=9000`, CODE = 'TESTQ';
mkdirSync('tests/out', { recursive: true });
const peer = spawn(process.execPath, ['tools/peerserver.cjs'], { stdio: 'ignore' });
const http = serve('dist', PORT);
await new Promise(r => setTimeout(r, 800));

const results = []; const ok = (name, pass, info = '') => { results.push({ name, pass }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${info ? '  (' + info + ')' : ''}`); };
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const errors = [];
async function open(name, url, ctxOpts = {}, init) {
  const ctx = await browser.newContext({ viewport: { width: 960, height: 540 }, ...ctxOpts });
  if (init) await ctx.addInitScript(init);
  const page = await ctx.newPage(); page.on('pageerror', e => errors.push(`${name}: ${e.message}`));
  await page.goto(url); return page;
}
const kit = (page, fn, arg) => page.evaluate(fn, arg);
const waitFor = async (page, fn, arg, ms = 20000) => { try { await page.waitForFunction(fn, arg, { timeout: ms, polling: 200 }); return true; } catch { return false; } };

try {
  // ---- host and 6 friends ----
  const host = await open('host', `${BASE}&autohost=1&name=Host&code=${CODE}`);
  ok('Host opens a room with a code', await waitFor(host, c => window.KIT && KIT.net.code === c, CODE), CODE);
  const join = `${BASE}&room=${CODE}&autojoin=1`;
  // a fake Xbox controller: the test pushes its left stick through window.__pad
  const padInit = () => { window.__pad = { axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; navigator.getGamepads = () => [{ id: 'Xbox Wireless Controller (STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', axes: window.__pad.axes, buttons: window.__pad.buttons, timestamp: performance.now() }]; };
  const friends = [];
  for (let i = 1; i <= 4; i++) friends.push(await open('kbm' + i, `${join}&name=Friend${i}`));
  const pad = await open('pad', `${join}&name=PadPal`, {}, padInit); friends.push(pad);
  const phone = await open('phone', `${join}&name=Phone`, { ...devices['Pixel 7 landscape'] }); friends.push(phone);
  const all = [host, ...friends];
  const roomFull = await Promise.all(all.map(p => waitFor(p, () => window.KIT && KIT.net.players.size === 7)));
  ok('All 7 players see a full room of 7 in the lobby', roomFull.every(Boolean), roomFull.map(Number).join(''));
  await host.screenshot({ path: 'tests/out/lobby-host.png' });

  // ---- an 8th is turned away ----
  const eighth = await open('eighth', `${join}&name=TooMany`);
  ok('An 8th player is told the room is full', await waitFor(eighth, () => /full/i.test(document.getElementById('nk-err').textContent)));
  await eighth.context().close();

  // ---- start ----
  await host.click('#nk-start');
  const running = await Promise.all(all.map(p => waitFor(p, () => KIT.game.running && KIT.game.players.size === 7)));
  ok('Start puts every player in the match with all 7 drawn', running.every(Boolean), running.map(Number).join(''));

  // ---- keyboard: Friend1 holds W ----
  const f1 = friends[0], f1id = await kit(f1, () => KIT.net.myId);
  const seen = id => kit(host, id => { const P = KIT.game.players.get(id); return P && P.last ? [P.last.x, P.last.z] : null; }, f1id);
  const before = await seen(); await f1.bringToFront(); await f1.keyboard.down('KeyW'); await f1.waitForTimeout(1500); await f1.keyboard.up('KeyW'); await f1.waitForTimeout(600);
  const after = await seen(); const moved = before && after ? Math.hypot(after[0] - before[0], after[1] - before[1]) : 0;
  ok('A keyboard player walks and the host sees them move', moved > 1, moved.toFixed(2) + ' m');
  // and a third player sees it through the host's snapshots
  const f2view = await kit(friends[1], id => { const P = KIT.game.players.get(id); return P ? [P.g.position.x, P.g.position.z] : null; }, f1id);
  ok('Other players see that move through the host', f2view && Math.hypot(f2view[0] - after[0], f2view[1] - after[1]) < 0.6);

  // ---- controller: push the left stick forward ----
  const p0 = await kit(pad, () => { const f = KIT.game.me.feet(); return [f.x, f.z]; });
  await kit(pad, () => { window.__pad.axes[1] = -1; }); await pad.waitForTimeout(1500); await kit(pad, () => { window.__pad.axes[1] = 0; });
  const p1 = await kit(pad, () => { const f = KIT.game.me.feet(); return [f.x, f.z]; });
  ok('An Xbox controller stick walks the player', Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) > 1, `device ${await kit(pad, () => KIT.input.device)}`);
  await kit(pad, () => { window.__pad.buttons[0].pressed = true; }); await pad.waitForTimeout(150);
  const padJump = await kit(pad, () => KIT.game.me.vy); await kit(pad, () => { window.__pad.buttons[0].pressed = false; });
  ok('The A button jumps', padJump > 0 || !(await kit(pad, () => KIT.game.me.grounded)));

  // ---- phone: touch stick and the JUMP button ----
  ok('A phone shows the touch controls', await kit(phone, () => document.getElementById('nk-touch').classList.contains('on') && document.body.dataset.device === 'touch'));
  const cdp = await phone.context().newCDPSession(phone);
  const t0 = await kit(phone, () => { const f = KIT.game.me.feet(); return [f.x, f.z]; });
  const tp = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
  await tp('touchStart', 150, 300); for (let i = 1; i <= 6; i++) { await tp('touchMove', 150, 300 - i * 10); await phone.waitForTimeout(30); }
  await phone.waitForTimeout(1500); await tp('touchEnd');
  const t1 = await kit(phone, () => { const f = KIT.game.me.feet(); return [f.x, f.z]; });
  ok('The touch stick walks the player', Math.hypot(t1[0] - t0[0], t1[1] - t0[1]) > 1, Math.hypot(t1[0] - t0[0], t1[1] - t0[1]).toFixed(2) + ' m');
  await phone.screenshot({ path: 'tests/out/phone.png' });

  // ---- crates: the host knocks one, everyone sees it land in the same place ----
  await kit(host, () => KIT.game.crates[0].body.applyImpulse({ x: 60, y: 60, z: 0 }, true)); await host.waitForTimeout(2500);
  const hc = await kit(host, () => { const t = KIT.game.crates[0].body.translation(); return [t.x, t.y, t.z]; });
  const cc = await kit(friends[2], () => { const t = KIT.game.crates[0].m.position; return [t.x, t.y, t.z]; });
  const cd = Math.hypot(hc[0] - cc[0], hc[1] - cc[1], hc[2] - cc[2]);
  ok('Crates the host simulates land in the same place for everyone', cd < 0.3, cd.toFixed(3) + ' m apart');

  // ---- quality and draw calls ----
  await kit(host, () => KIT.quality.set('high')); await host.waitForTimeout(500);
  const draws = await kit(host, () => new Promise(res => requestAnimationFrame(() => res(KIT.game.lastDraws ?? null))));
  ok('Quality switches to High on request', (await kit(host, () => KIT.quality.level)) === 'high', draws != null ? draws + ' draw calls' : '');
  await host.screenshot({ path: 'tests/out/match-host.png' });

  // ---- leaving ----
  await friends[3].context().close();
  ok('When a player closes the tab the host and others drop them', await waitFor(host, () => KIT.net.players.size === 6 && KIT.game.players.size === 6) && await waitFor(friends[0], () => KIT.game.players.size === 6));
} catch (e) { ok('Test run finished without crashing', false, e.message); }

ok('No page threw an error', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close(); http.close(); peer.kill();
const failed = results.filter(r => !r.pass).length;
console.log(`\n${results.length - failed} of ${results.length} passed`);
process.exit(failed ? 1 : 0);
