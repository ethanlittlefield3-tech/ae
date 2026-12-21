// ---------- the whole-night soak test: one TV, six bots and an idle player, RANDOM game after game, the way a long night goes ----------
// Every game at its real length, in fast-forward (the page's clock is run by hand; the picture is drawn once a second of
// game time, enough to load what each game puts on the graphics card). After each game, on its drinks card, the test
// notes what the TV page is holding once the games are put away: the JavaScript heap after a garbage collection, the
// page's elements, the renderer's geometries, textures and shader programs. It fails on any error, on a night that
// stops moving (a game that will not end is shown as it was: the TV's picture flag and the game's own plain numbers),
// and on what is left over between games growing as the night goes on.
// A night of every game once only shows what loading each game for the first time costs (its code stays): the leak
// check is the second lap, twelve more games that were all loaded before, which must leave nothing behind.
// Usage: npm run build && node tests/soak.mjs [games]   (default: every game once and twelve again, about an hour here)
// Env: SOAK_DIST (dist), SOAK_BOTS (6), SOAK_CAP (virtual minutes one game may take, 25), SOAK_ONLY=id,id (only those games:
// the rest are hidden on this TV, so a lap is those games; one game is played back to back, see the end), SOAK_Q (the
// picture level: high unless told, or med, low, auto).
import { createRequire } from 'node:module';
import { serve } from '../tools/serve.mjs';
const require = createRequire(import.meta.url);
let playwright; try { playwright = require('playwright'); } catch { playwright = await import('playwright'); }
const { chromium } = playwright;

const PORT = +process.env.SOAK_PORT || 8098, BOTS = +process.env.SOAK_BOTS || 6, CAP = (+process.env.SOAK_CAP || 25) * 60000, PIC = process.env.SOAK_Q || 'high';
const http = serve(process.env.SOAK_DIST || 'dist', PORT);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 640, height: 360 } });
const page = await ctx.newPage(), errs = [];
page.on('pageerror', e => errs.push(e.message.slice(0, 200)));
page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 200)); });
const cdp = await ctx.newCDPSession(page);
const fail = async why => { console.log('FAIL  ' + why); await done(1); };
const done = async code => { await Promise.race([browser.close().catch(() => { }), new Promise(r => setTimeout(r, 10000))]); http.close(); process.exit(code); };
// a page that stops answering (its main thread held, or waiting on the graphics process) is the worst thing a night can
// do, and it must not hang the test with it: every call into the page has two minutes of real time
let where = 'starting';
const within = (p, what) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error(`${what} took over 2 minutes (${where})`)), 120000))]);

await page.clock.install();
await page.goto(`http://127.0.0.1:${PORT}/?nosplash=1&nofs=1&mute=1&net=local&bots=${BOTS}`, { timeout: 60000 });
const run = ms => within(page.clock.runFor(ms), 'moving the clock'), get = (fn, arg) => within(page.evaluate(fn, arg), 'asking the page');
for (let k = 0; k < 60 && !(await get(() => window.AE && AE.state === 'lobby' && AE.seats.list.length >= 1)); k++) await new Promise(r => setTimeout(r, 500));
if (process.env.SOAK_ONLY) { const keep = process.env.SOAK_ONLY.split(','); await get(k => localStorage.setItem('ae-hidden', JSON.stringify(AE.GAMES.map(g => g.id).filter(id => !k.includes(id)))), keep); await page.reload(); for (let k = 0; k < 60 && !(await get(() => window.AE && AE.state === 'lobby' && AE.seats.list.length >= 1)); k++) await new Promise(r => setTimeout(r, 500)); }
// the TV's keyboard seat sits in too, as somebody who never touches anything: with a person in the room the picker is a
// person, so the story card and the drinks card run their clocks (a bot picker presses START and NEXT within a second or
// two, quicker than the test looks), and every game must also end with a player who does nothing
await get(() => AE.seats.addKeyboard());
// the picture stays at one level all night. On Auto the TV picks it by how fast frames come, and here frames come slowly
// whenever this machine is busy (between two moves of the clock the page runs on real time); Low turns shadows off, and
// every material a game keeps for good then compiles its shaders again, which the count of programs cannot tell from a leak
await get(q => KIT.quality.set(q), PIC);
const GAMES = await get(() => AE.pool.length), LAP2 = 12, WANT = +process.argv[2] || GAMES + LAP2;
console.log(`soak: ${WANT} games (${GAMES} in the pack), ${BOTS} bots and an idle keyboard seat, RANDOM, real lengths in fast-forward, picture ${PIC}`);
// the picture once a second of game time; the rest of the frames update everything but draw nothing
await get(() => { const R = KIT.renderer, real = R.render.bind(R); let last = -1e9; R.render = (sc, cam) => { const t = performance.now(); if (t - last >= 1000) { last = t; real(sc, cam); } else { if (sc && sc.updateMatrixWorld) sc.updateMatrixWorld(); if (cam && cam.parent === null) cam.updateMatrixWorld(); } }; });
await get(() => { AE.menu(); }); await run(2000);
await get(s => { AE.cap = s; }, CAP / 1000 + 600); // (the TV would stop a game that runs far past its time: here the soak's own limit comes first, with what the game was doing)
await get(() => AE.random());

const rows = []; let curN = 0, measured = 0;
const measure = async () => {
  await within(cdp.send('HeapProfiler.collectGarbage'), 'a garbage collection'); await within(cdp.send('HeapProfiler.collectGarbage'), 'a garbage collection');
  const heap = (await within(cdp.send('Runtime.getHeapUsage'), 'the heap size')).usedSize;
  return { heap: +(heap / 1048576).toFixed(1), ...await get(() => { const m = KIT.renderer.info.memory; return { els: document.getElementsByTagName('*').length, geo: m.geometries, tex: m.textures, prog: (KIT.renderer.info.programs || []).length, threw: AE.threw.length, q: KIT.quality.level + (KIT.quality.shrink ? ' smaller ' + KIT.quality.shrink : '') }; }) };
};
// what a game that will not end was doing: whether the TV thought it had no picture, and the game's own plain numbers
const snap = () => get(() => { const g = AE.game, o = { dark: AE.dark, darks: AE.darks }; if (g) for (const k of Object.keys(g)) { try { const x = g[k]; if (x == null || ['number', 'string', 'boolean'].includes(typeof x)) o[k] = typeof x === 'number' ? +x.toFixed(2) : x; } catch (e) { } } return JSON.stringify(o).slice(0, 800); }).catch(e => 'no answer: ' + e.message);
const t0 = Date.now(); let cur = null, since = 0, state = '', stateSince = 0, v = 0;
try { while (rows.length < WANT) {
  await run(2000); v += 2000;
  const s = await get(() => { const g = AE.game; if (AE.state === 'game' && g && !g.__soak) g.__soak = window.__soakN = (window.__soakN || 0) + 1; return { st: AE.state, id: g && g.def ? g.def.id : null, n: g && g.__soak || 0 }; }); // (each game counted once: the same game comes round again in the second lap)
  if (s.st !== state) { state = s.st; stateSince = v; }
  where = `${s.st}${s.id ? ' of ' + s.id : ''}, ${Math.round(v / 60000)} virtual min into the night, after ${rows.length} games`;
  if (s.st === 'game' && s.n && s.n !== curN) { cur = s.id; curN = s.n; since = v; }
  if (s.st === 'drinks' && curN > measured) {
    measured = curN; const m = await measure(), mins = +((v - since) / 60000).toFixed(1);
    rows.push({ n: rows.length + 1, id: cur, mins, ...m });
    console.log(`${String(rows.length).padStart(2)}  ${cur.padEnd(12)} ${String(mins).padStart(5)} min  heap ${String(m.heap).padStart(6)} MB  elements ${String(m.els).padStart(5)}  geometries ${String(m.geo).padStart(4)}  textures ${String(m.tex).padStart(3)}  programs ${String(m.prog).padStart(3)}  ${m.q}  errors ${m.threw + errs.length}  (${Math.round((Date.now() - t0) / 1000)} s)`);
  }
  if (errs.length) await fail('the TV page threw: ' + errs.slice(0, 3).join(' | '));
  if (s.st === 'game' && v - since > CAP) await fail(`${cur} was still going after ${CAP / 60000} virtual minutes: ${await snap()}`);
  if (s.st !== 'game' && v - stateSince > 3 * 60000) await fail(`the night stopped on "${s.st}" for 3 virtual minutes`);
} } catch (e) { await fail('the TV page stopped answering: ' + e.message); }
const threw = await get(() => AE.threw.map(e => `${e.game}: ${e.msg}`).slice(0, 5));
if (threw.length) await fail('games threw (the safety net caught them): ' + threw.join(' | '));
// what is left over between games must not keep growing. With a second lap: its last games against the end of the first
// (by then every game's code is loaded and everything a game keeps for good is made, so a second time adds nothing: the
// renderer's counts are exact, the heap and the page's elements move a little either way); a shorter night: its last third
// against its first (the first game warms up). A second lap grows well under a megabyte.
const lap = rows.length > GAMES + 4, avg = (a, k) => a.reduce((s, r) => s + r[k], 0) / a.length, third = Math.max(1, Math.floor(rows.length / 3));
const A = lap ? [rows[GAMES - 1]] : rows.slice(1, 1 + third), B = lap ? rows.slice(-4) : rows.slice(-third), grow = k => +(avg(B, k) - avg(A, k)).toFixed(1);
const LIMIT = lap ? { heap: 4, els: 60, geo: 8, tex: 4, prog: 6 } : { heap: 40, els: 150, geo: 60, tex: 25, prog: 40 };
const over = Object.keys(LIMIT).filter(k => rows.length >= 6 && grow(k) > LIMIT[k]);
console.log(`growth, ${lap ? 'end of the second lap against the end of the first' : 'last third against the first'}: heap ${grow('heap')} MB, elements ${grow('els')}, geometries ${grow('geo')}, textures ${grow('tex')}, programs ${grow('prog')}`);
const pics = [...new Set(rows.map(r => r.q))];
if (pics.length > 1) console.log(`the picture changed during the night (${pics.join(', ')}): programs then count kept materials compiled again`);
if (over.length) await fail('left over between games keeps growing: ' + over.map(k => `${k} +${grow(k)} (limit ${LIMIT[k]})`).join(', '));
// From a game's second play the browser may keep that play's own variables for a while after it ends (the getters of
// its test hooks hold them, and with them everything that play built and still has in a list): in a night it stayed for up
// to eight games, and BODYCAM's 15,000 pieces of mall were 5 MB of it. When it lets go is the browser's business, but
// right after the second play it is there every time, so one game played back to back (SOAK_ONLY=id, 2 games will do)
// is judged on that: the second play against the first
if (GAMES === 1 && rows.length >= 2) {
  const kept = +(rows[1].heap - rows[0].heap).toFixed(1);
  console.log(`the second play against the first: heap ${kept} MB`);
  if (kept > 1.5) await fail(`${rows[1].id} keeps ${kept} MB after its second play (limit 1.5): what it built and still holds in its own lists once it has ended`);
}
console.log(`PASS  a night of ${rows.length} games, nothing thrown, nothing growing (${Math.round((Date.now() - t0) / 60000)} min)`);
done(0);
