// ---------- the whole-night soak test: one TV, six bots, RANDOM game after game, the way a long night goes ----------
// Every game at its real length, in fast-forward (the page's clock is run by hand; the picture is drawn once a second of
// game time, enough to load what each game puts on the graphics card). After each game, on its drinks card, the test
// notes what the TV page is holding once the games are put away: the JavaScript heap after a garbage collection, the
// page's elements, the renderer's geometries, textures and shader programs. It fails on any error, on a night that
// stops moving, and on what is left over between games growing as the night goes on.
// Usage: npm run build && node tests/soak.mjs [games]   (default: every game once, about an hour here)
// Env: SOAK_DIST (dist), SOAK_BOTS (6), SOAK_CAP (virtual minutes one game may take, 25).
import { createRequire } from 'node:module';
import { serve } from '../tools/serve.mjs';
const require = createRequire(import.meta.url);
let playwright; try { playwright = require('playwright'); } catch { playwright = await import('playwright'); }
const { chromium } = playwright;

const PORT = 8098, BOTS = +process.env.SOAK_BOTS || 6, CAP = (+process.env.SOAK_CAP || 25) * 60000;
const http = serve(process.env.SOAK_DIST || 'dist', PORT);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 640, height: 360 } });
const page = await ctx.newPage(), errs = [];
page.on('pageerror', e => errs.push(e.message.slice(0, 200)));
page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 200)); });
const cdp = await ctx.newCDPSession(page);
const fail = async why => { console.log('FAIL  ' + why); await done(1); };
const done = async code => { try { await browser.close(); } catch { } http.close(); process.exit(code); };

await page.clock.install();
await page.goto(`http://127.0.0.1:${PORT}/?nosplash=1&nofs=1&mute=1&net=local&bots=${BOTS}`, { timeout: 60000 });
const run = ms => page.clock.runFor(ms), get = fn => page.evaluate(fn);
for (let k = 0; k < 60 && !(await get(() => window.AE && AE.state === 'lobby' && AE.seats.list.length >= 1)); k++) await new Promise(r => setTimeout(r, 500));
const GAMES = await get(() => AE.GAMES.length), WANT = Math.min(+process.argv[2] || GAMES, GAMES);
console.log(`soak: ${WANT} games of ${GAMES}, ${BOTS} bots, RANDOM, real lengths in fast-forward`);
// the picture once a second of game time; the rest of the frames update everything but draw nothing
await get(() => { const R = KIT.renderer, real = R.render.bind(R); let last = -1e9; R.render = (sc, cam) => { const t = performance.now(); if (t - last >= 1000) { last = t; real(sc, cam); } else { if (sc && sc.updateMatrixWorld) sc.updateMatrixWorld(); if (cam && cam.parent === null) cam.updateMatrixWorld(); } }; });
await get(() => { AE.menu(); }); await run(2000);
await get(() => AE.random());

const rows = [], seen = new Set();
const measure = async () => {
  await cdp.send('HeapProfiler.collectGarbage'); await cdp.send('HeapProfiler.collectGarbage');
  const heap = (await cdp.send('Runtime.getHeapUsage')).usedSize;
  return { heap: +(heap / 1048576).toFixed(1), ...await get(() => { const m = KIT.renderer.info.memory; return { els: document.getElementsByTagName('*').length, geo: m.geometries, tex: m.textures, prog: (KIT.renderer.info.programs || []).length, threw: AE.threw.length }; }) };
};
const t0 = Date.now(); let cur = null, since = 0, state = '', stateSince = 0, v = 0;
while (rows.length < WANT) {
  await run(2000); v += 2000;
  const s = await get(() => ({ st: AE.state, id: AE.game && AE.game.def ? AE.game.def.id : null }));
  if (s.st !== state) { state = s.st; stateSince = v; }
  if (s.st === 'game' && s.id && s.id !== cur) { cur = s.id; since = v; }
  if (s.st === 'drinks' && cur && !seen.has(cur)) {
    seen.add(cur); const m = await measure(), mins = +((v - since) / 60000).toFixed(1);
    rows.push({ n: rows.length + 1, id: cur, mins, ...m });
    console.log(`${String(rows.length).padStart(2)}  ${cur.padEnd(12)} ${String(mins).padStart(5)} min  heap ${String(m.heap).padStart(6)} MB  elements ${String(m.els).padStart(5)}  geometries ${String(m.geo).padStart(4)}  textures ${String(m.tex).padStart(3)}  programs ${String(m.prog).padStart(3)}  errors ${m.threw + errs.length}  (${Math.round((Date.now() - t0) / 1000)} s)`);
  }
  if (errs.length) await fail('the TV page threw: ' + errs.slice(0, 3).join(' | '));
  if (s.st === 'game' && v - since > CAP) await fail(`${cur} was still going after ${CAP / 60000} virtual minutes`);
  if (s.st !== 'game' && v - stateSince > 3 * 60000) await fail(`the night stopped on "${s.st}" for 3 virtual minutes`);
}
const threw = await get(() => AE.threw.map(e => `${e.game}: ${e.msg}`).slice(0, 5));
if (threw.length) await fail('games threw (the safety net caught them): ' + threw.join(' | '));
// what is left over between games must not keep growing: the last third against the first third (the first game warms up)
const third = Math.max(1, Math.floor(rows.length / 3)), avg = (a, k) => a.reduce((s, r) => s + r[k], 0) / a.length;
const A = rows.slice(1, 1 + third), B = rows.slice(-third), grow = k => +(avg(B, k) - avg(A, k)).toFixed(1);
const LIMIT = { heap: 40, els: 150, geo: 60, tex: 25, prog: 40 }, over = Object.keys(LIMIT).filter(k => rows.length >= 6 && grow(k) > LIMIT[k]);
console.log(`growth, last third against the first: heap ${grow('heap')} MB, elements ${grow('els')}, geometries ${grow('geo')}, textures ${grow('tex')}, programs ${grow('prog')}`);
if (over.length) await fail('left over between games keeps growing: ' + over.map(k => `${k} +${grow(k)} (limit ${LIMIT[k]})`).join(', '));
console.log(`PASS  a night of ${rows.length} games, nothing thrown, nothing growing (${Math.round((Date.now() - t0) / 60000)} min)`);
done(0);
