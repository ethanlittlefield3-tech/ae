// Rules that need no browser: the bomb manual of CUT THE RED ONE and the drinks card. Run with: node --test tests/logic.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { rng } from '../src/ae/rng.js';
import { makeBomb, makeStage, solve, deal, evalCond, resolve, scrapText, COLORS } from '../src/ae/games/redone-logic.js';
import { openCard, give, finish, totals, nextPicker } from '../src/ae/drinks.js';

test('a bomb has the wires, serial, light, batteries and sticker the manual talks about', () => {
  for (let s = 1; s <= 200; s++) {
    const b = makeBomb(4 + s % 3, rng(s));
    assert.equal(b.wires.length, 4 + s % 3);
    assert.ok(b.wires.every(w => COLORS.some(c => c.id === w)));
    assert.ok(new Set(b.wires).size >= 3, 'at least three colours of wire, so the bomb is never four of the same');
    assert.match(b.serial, /^[A-Z][0-9][A-Z][0-9]$/);
    assert.ok(b.batteries >= 1 && b.batteries <= 3);
    assert.ok(b.light && b.sticker);
  }
});

test('every stage of the manual names exactly one wire, and it is the safe one', () => {
  let n = 0;
  for (let s = 1; s <= 400; s++) for (let level = 0; level <= 2; level++) for (let k = 3; k <= 6; k++) {
    const r = rng(s * 31 + level * 7 + k), b = makeBomb(4 + (s + level) % 3, r);
    let live = b.wires.map((_, i) => i);
    for (let cut = 0; cut < 3 && live.length > 2; cut++) {
      const st = makeStage(b, live, { scraps: k, level, rnd: r });
      assert.ok(live.includes(st.safe), 'the safe wire is still in one piece');
      assert.ok(st.scraps.length >= k && st.scraps.length <= k + 1, `asked for ${k} scraps, got ${st.scraps.length}`);
      const named = solve(st, b, live);
      assert.deepEqual(named, [st.safe], `seed ${s} level ${level} k ${k} cut ${cut}: the scraps name ${named}, the safe wire is ${st.safe}`);
      for (const sc of st.scraps) assert.ok(scrapText(sc).length > 12);
      live = live.filter(i => i !== st.safe); n++;
    }
  }
  assert.ok(n > 3000);
});

test('level 1 and up splits the true rule over two scraps, so two readers have to talk', () => {
  const r = rng(5), b = makeBomb(5, r), st = makeStage(b, [0, 1, 2, 3, 4], { scraps: 5, level: 1, rnd: r });
  const ptr = st.scraps.filter(s => s.kind === 'pointer'), marked = st.scraps.filter(s => s.kind === 'marked');
  assert.ok(ptr.length >= 1 && marked.length >= 2);
  assert.ok(ptr.some(p => evalCond(p.cond, b, [0, 1, 2, 3, 4]) && marked.some(m => m.mark === p.mark)));
});

test('a wire description that fits no wire, or two wires, names nothing', () => {
  const view = ['red', 'blue', 'red', 'green'];
  assert.equal(resolve({ k: 'only', c: 'red' }, view), -1);
  assert.equal(resolve({ k: 'only', c: 'blue' }, view), 1);
  assert.equal(resolve({ k: 'firstOf', c: 'red' }, view), 0);
  assert.equal(resolve({ k: 'lastOf', c: 'red' }, view), 2);
  assert.equal(resolve({ k: 'rightOf', c: 'blue' }, view), 2);
  assert.equal(resolve({ k: 'leftOf', c: 'blue' }, view), 0);
  assert.equal(resolve({ k: 'rightOf', c: 'green' }, view), -1);
  assert.equal(resolve({ k: 'nth', n: 2, from: 'right' }, view), 2);
  assert.equal(resolve({ k: 'middle' }, view), -1);
  assert.equal(resolve({ k: 'middle' }, ['red', 'blue', 'red']), 1);
});

test('the scraps are dealt so every reader holds one, and no scrap is lost', () => {
  for (let readers = 1; readers <= 6; readers++) for (let k = 3; k <= 7; k++) {
    const hands = deal(Array.from({ length: k }, (_, i) => ({ i })), readers, rng(readers * 10 + k));
    assert.equal(hands.length, readers);
    assert.equal(hands.flat().length, k);
    if (k >= readers) assert.ok(hands.every(h => h.length >= 1));
  }
});

test('the drinks card: sips taken, sips handed out, and a giver never drinks their own', () => {
  const rows = openCard([{ id: 'a', take: 2, note: 'Busted twice' }, { id: 'b', give: 2, note: 'Got away' }], ['a', 'b', 'c']);
  assert.equal(rows.length, 3);
  assert.equal(give(rows, 'b', 'b'), false);
  assert.equal(give(rows, 'a', 'c'), false, 'a has nothing to hand out');
  assert.equal(give(rows, 'b', 'c'), true);
  finish(rows, rng(3));
  const t = Object.fromEntries(totals(rows).map(r => [r.id, r.sips]));
  assert.equal(t.a + t.c, 4); assert.equal(t.b, 0);
  assert.ok(rows.every(r => r.left === 0));
});

test('a lone player has nobody to hand sips to, so none are handed out', () => {
  const rows = openCard([{ id: 'a', give: 3 }], ['a']); finish(rows, rng(1));
  assert.equal(totals(rows)[0].sips, 0);
});

test('the biggest drinker picks the next game; the first seat picks when nobody has drunk or on a tie', () => {
  assert.equal(nextPicker([{ uid: 'a', sips: 0, idx: 0 }, { uid: 'b', sips: 0, idx: 1 }]), 'a');
  assert.equal(nextPicker([{ uid: 'a', sips: 1, idx: 0 }, { uid: 'b', sips: 4, idx: 1 }, { uid: 'c', sips: 4, idx: 2 }]), 'b');
  assert.equal(nextPicker([]), null);
});

// ----- the menu catalog matches every game file -----
import { CATALOG } from '../src/ae/catalog.js';
test('Every catalog line matches its game file (id, title, colour, tagline, tags)', async () => {
  const ids = new Set();
  for (const c of CATALOG) {
    const g = (await c.load()).default; assert.ok(!ids.has(c.id), 'duplicate ' + c.id); ids.add(c.id);
    for (const k of ['id', 'title', 'color', 'tagline']) assert.equal(c[k], g[k], `${c.id}.${k}`);
    assert.deepEqual(c.tags, g.tags, `${c.id}.tags`); assert.equal(typeof g.create, 'function', c.id);
  }
});

// ----- HIGHJACK: the script, the questions, the review and the drinks -----
import { SCENES, sceneIndex, ASKS, PREZ, asksFor, topAsk, voted, review, credit, goofs, tally } from '../src/ae/games/highjack-logic.js';
test('HIGHJACK is ten scenes in order, about five minutes long', () => {
  assert.equal(SCENES.length, 10); assert.deepEqual(SCENES.map(s => s.no), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.equal(sceneIndex('drop'), 0); assert.equal(sceneIndex('end'), 9); assert.equal(sceneIndex('nope'), -1);
  const len = SCENES.reduce((a, s) => a + s.len, 0); assert.ok(len >= 240 && len <= 330, `${len} s`);
  assert.ok(SCENES.every(s => s.name && s.obj && s.tag));
});
test('each crew member gets three different questions for the President, and the most picked one gets asked', () => {
  for (let s = 1; s < 50; s++) { const q = asksFor(rng(s)); assert.equal(q.length, 3); assert.equal(new Set(q).size, 3); assert.ok(q.every(i => ASKS[i])); }
  assert.ok(ASKS.every(a => a.q && a.a) && PREZ.length >= 5);
  assert.equal(topAsk([4, 2, 4, 2, 7]), 4, 'a tie goes to the one picked first');
  assert.equal(topAsk([]), -1);
});
test("the President's pick: the crew member pointed at most drinks (a tie, both drink)", () => {
  assert.deepEqual(voted(['a', 'b', 'a']), ['a']);
  assert.deepEqual(voted(['a', 'b']).sort(), ['a', 'b']);
  assert.deepEqual(voted([]), []);
});
test('the review: a big box office is FRESH, a flop is ROTTEN, and the score stays between 8 and 99', () => {
  assert.ok(!review(0, 7).fresh); assert.equal(review(0, 7).pct, 12); assert.ok(review(1000, 7).fresh); assert.equal(review(1000, 7).pct, 99);
  assert.ok(review(-50, 3).pct >= 8); assert.match(review(80, 4).quote, /^".+"$/);
});
test('HIGHJACK drinks: every screw-up is a sip (3 at most), the MVP hands out 3, the pick drinks 1 more', () => {
  assert.equal(goofs({}), 0); assert.equal(goofs({ booted: 1, missed: 1, flat: 5, blown: 2 }), 4, 'cargo and grenades count 2 at most');
  const rows = tally([{ id: 'a', pts: 9, kos: 5 }, { id: 'b', pts: 2, booted: 1, sucked: 1, off: 1, charred: 1 }, { id: 'c', pts: 0 }], { fresh: true, pick: ['c'] });
  assert.deepEqual(rows.map(r => [r.take, r.give, r.win]), [[0, 3, true], [3, 0, true], [1, 0, true]]);
  assert.equal(rows[0].note, 'MVP · 5 KOs'); assert.equal(rows[2].note, 'Pres. pick');
  assert.ok(tally([{ id: 'a', pts: 0 }], {}).every(r => r.give === 0 && !r.win), 'no points, no MVP');
});
test('the drinks card notes are short (they sit under each player)', () => {
  const all = [{}, { kos: 9 }, { hits: 12 }, { bull: 1 }, { finish: 1 }, { boss: 30 }, { booted: 1 }, { sucked: 1 }, { missed: 1 }, { charred: 1 }, { off: 1 }, { flat: 3 }, { splat: 1 }, { blown: 4 }, { plant: 9 }, { kos: 1 }, { hits: 1 }];
  for (const s of all) assert.ok(credit(s).length <= 15, credit(s));
});

// ----- HEIST: roles, sight lines, the road and the payout -----
import { ROLES as HS_ROLES, rolesFor as hsRoles, DOORS as HS_DOORS, WALLS as HS_WALLS, clear as hsClear, inCone as hsCone, sees as hsSees, rayHit as hsRay, roadAt as hsRoadAt, roadS as hsRoadS, ROAD_LEN as HS_LEN, SPOTS as HS_SPOTS, payout as hsPayout, target as hsTarget, money as hsMoney } from '../src/ae/games/heist-logic.js';
test('HEIST hands out a different role to every crook, seven roles for seven, each with its own button', () => {
  assert.equal(HS_ROLES.length, 7);
  for (let n = 1; n <= 7; n++) { const r = hsRoles(n); assert.equal(r.length, n); assert.equal(new Set(r).size, n); }
  assert.equal(new Set(HS_ROLES.map(r => r.act)).size, 7);
  assert.deepEqual(hsRoles(2), ['driller', 'hacker'], 'the fewest players still get the driller and the hacker');
});
test('HEIST guards cannot see through walls or shut doors, and the inside man is invisible until he carries loot', () => {
  const sec = HS_DOORS.find(d => d.id === 'sec');
  assert.equal(hsClear(-8.5, -3, -5.5, -3, [sec]), false, 'the shut security door blocks the view');
  assert.equal(hsClear(-8.5, -3, -5.5, -3, []), true, 'the open doorway does not');
  assert.equal(hsClear(0, 3, 0, -6, []), false, 'the teller wall hides the vault hall from the lobby');
  assert.equal(hsCone(0, 0, 0, 5, 0.5, 0, 3), true); assert.equal(hsCone(0, 0, 0, 5, 0.5, 0, -3), false, 'nothing behind his back');
  const guard = { x: 0, z: 2, h: 0, len: 5, half: 0.55 }, crook = { x: 0, z: 4, role: 'hacker', bags: [] }, inside = { x: 0, z: 4, role: 'inside', bags: [] };
  assert.equal(hsSees(guard, crook, []), true); assert.equal(hsSees(guard, inside, []), false);
  assert.equal(hsSees(guard, { ...inside, bags: [{}] }, []), true, 'loot gives the inside man away');
  assert.ok(Math.abs(hsRay(0, 3, 0, -1, 10, HS_WALLS) - (3 - (-1.35))) < 1e-6, 'a flashlight ray stops at the near side of the teller wall');
});
test('HEIST van road: every parking spot is on the road, and a spot maps back to itself', () => {
  for (const s of HS_SPOTS) { const p = hsRoadAt(hsRoadS(s.x, s.z)); assert.ok(Math.hypot(p.x - s.x, p.z - s.z) < 1e-6, s.id); }
  assert.ok(HS_LEN > 50);
});
test('HEIST payout: cuffed drinks 2 and loses, short of the target everyone drinks 1, the top earner hands out 2', () => {
  const crew = (take) => [{ id: 'a', role: 'driller', cuffed: true, aboard: false, heat: 40, take: 0 }, { id: 'b', role: 'bagman', cuffed: false, aboard: true, heat: 5, take }, { id: 'c', role: 'wheel', cuffed: false, aboard: true, heat: 0, take: 0 }];
  const bad = hsPayout(crew(300000), { take: 300000 });
  assert.deepEqual(bad.map(r => [r.take, r.give, r.win]), [[3, 0, false], [1, 2, false], [1, 0, false]]);
  const good = hsPayout(crew(hsTarget(3)), { take: hsTarget(3) });
  assert.deepEqual(good.map(r => [r.take, r.give, r.win]), [[3, 0, false], [0, 2, true], [0, 1, true]]);
  assert.equal(hsMoney(1500000), '$1.5M'); assert.equal(hsMoney(1000000), '$1M'); assert.equal(hsMoney(40000), '$40K');
});
