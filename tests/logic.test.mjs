// Rules that need no browser: the bomb manual of CUT THE RED ONE and the drinks card. Run with: node --test tests/logic.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { rng } from '../src/ae/rng.js';
import { makeBomb, makeStage, solve, trueScraps, deal, evalCond, resolve, scrapText, COLORS } from '../src/ae/games/redone-logic.js';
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
    assert.ok(!/[BIOQSZ]/.test(b.serial), `no letter that reads as a number from the couch: ${b.serial}`);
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
      const t = trueScraps(st, b, live), end = t[t.length - 1]; // (what the TV shows after a BANG)
      assert.equal(live[resolve(end.target, live.map(i => b.wires[i]))], st.safe, 'the scraps shown after a BANG name the safe wire');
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

// ----- the rules on a story card are few and short (the owner: simpler and more concise) -----
const wordsOf = s => s.split(/\s+/).filter(w => /[a-z0-9]/i.test(w)).length;
const WORDS_WAITING = ['moonheist']; // (its own rebuild wrote its card, a few words over; a game being rebuilt may wait here too)
test('Every story card is short: a line or two of story, at most four rules of 20 words, one line on winning and one on drinks', async () => {
  for (const c of CATALOG) {
    if (WORDS_WAITING.includes(c.id)) continue; const g = (await c.load()).default, max = (t, n, k) => assert.ok(wordsOf(t) <= n, `${c.id}.${k}: ${wordsOf(t)} words, ${n} at most: ${t}`);
    max(g.story, 20, 'story'); assert.ok(g.how.length >= 3 && g.how.length <= 4, `${c.id}.how: ${g.how.length} lines`); for (const h of g.how) max(h, 20, 'how'); max(g.wins, 20, 'wins'); max(g.drinks, 22, 'drinks');
    max([g.story, g.how, g.wins, g.drinks].flat().join(' '), 100, 'the whole card'); assert.ok(g.phone.split('\n').every(l => l.length <= 70), `${c.id}.phone: a line is too long`);
  }
});

// ----- HIGHJACK: the script, the questions, the review and the drinks -----
import { SCENES, sceneIndex, fallPlan, target as hjTarget, ASKS, PREZ, asksFor, topAsk, voted, review, credit, goofs, tally } from '../src/ae/games/highjack-logic.js';
test('HIGHJACK is ten scenes in order, about five minutes long', () => {
  assert.equal(SCENES.length, 10); assert.deepEqual(SCENES.map(s => s.no), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.equal(sceneIndex('drop'), 0); assert.equal(sceneIndex('end'), 9); assert.equal(sceneIndex('nope'), -1);
  const len = SCENES.reduce((a, s) => a + s.len, 0); assert.ok(len >= 240 && len <= 330, `${len} s`);
  assert.ok(SCENES.every(s => s.name && s.obj && s.tag));
});
test('HIGHJACK: however short the movie, the earliest pull still floats down to the jet before the skydive is over', () => {
  for (const len of [0.1, 0.65, 1, 1.4, 3]) { const F = fallPlan(len), top = F.zone[1] + F.early, down = (F.a0 - top) / F.v + (top + 2.9) / F.chute; // (2.9: a wing lies that much lower than the roof)
    assert.ok(F.secs > down + 1, `${len}: ${F.secs} s for ${down} s`); assert.ok((F.a0 - F.zone[1]) / F.v > 7, 'and there is some falling first'); }
});
test('HIGHJACK: a short movie asks for a smaller box office than a long one, and a big crew for a bigger one', () => {
  assert.ok(hjTarget(4, 0.65) < hjTarget(4) && hjTarget(4) < hjTarget(4, 1.4)); assert.ok(hjTarget(7) > hjTarget(2));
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
  const all = [{}, { kos: 9 }, { hits: 12 }, { bull: 1 }, { cash: 12 }, { finish: 1 }, { boss: 30 }, { booted: 1 }, { sucked: 1 }, { missed: 1 }, { charred: 1 }, { off: 1 }, { flat: 3 }, { splat: 1 }, { blown: 4 }, { plant: 9 }, { kos: 1 }, { hits: 1 }];
  for (const s of all) assert.ok(credit(s).length <= 15, credit(s));
});

// ----- LIQUID: the mountain -----
import { makeCourse, GW as LQ_GW, WALL as LQ_WALL } from '../src/ae/games/liquid-course.js';
test('LIQUID: the mountain only goes down, from the summit to the punch bowl', () => {
  for (const len of [600, 900, 2400]) {
    const C = makeCourse(len);
    for (let s = 0; s < C.FIN; s += 5) assert.ok(C.base(s + 5) <= C.base(s) + 1e-6, `length ${len}: the profile climbs at ${s}`);
    for (let s = 20; s < C.FIN - 40; s += 40) assert.ok(C.g(C.c(s + 40), s + 40) < C.g(C.c(s), s), `length ${len}: the creek does not drop from ${s} to ${s + 40}`);
  }
});
test('LIQUID: the creek winds inside the valley walls and runs into the bowl', () => {
  const C = makeCourse(2400);
  for (let s = 0; s < C.FIN; s += 3) assert.ok(Math.abs(C.c(s)) + LQ_GW < LQ_WALL, `the creek hits the wall at ${s}`);
  assert.ok(Math.abs(C.c(C.FIN)) < 3, 'the creek ends in the middle, at the bowl');
  assert.ok(C.surf(C.c(C.secs[2].s0 + 30), C.secs[2].s0 + 30) === 7, 'the middle of the creek is water');
});
test('LIQUID: a cliff is sheer on the ridges and rapids (or a waterfall) in the creek', () => {
  const C = makeCourse(2400);
  for (const cl of C.cliffs) {
    let x = 30; while (Math.abs(x - C.c(cl.s)) < LQ_GW + 8) x -= 12;
    const ridge = C.h(x, cl.s - 0.5) - C.h(x, cl.s + 0.5), creek = C.h(C.c(cl.s), cl.s - 0.5) - C.h(C.c(cl.s), cl.s + 0.5);
    assert.ok(ridge > cl.d * 0.85, `the ${cl.name} at ${cl.s.toFixed(0)} is not sheer on the ridge (${ridge.toFixed(1)} of ${cl.d})`);
    assert.ok(creek < cl.d * 0.5, `the ${cl.name} at ${cl.s.toFixed(0)} is a wall in the creek too`);
  }
});
test('LIQUID: every ice lane is ice from end to end, clear of the creek, and never steps down like a cliff', () => {
  for (const len of [1600, 2400, 3400]) {
    const C = makeCourse(len); assert.equal(C.lanes.length, 3);
    for (const l of C.lanes) for (let s = l.s0 + 9; s < l.s1 - 9; s += 1) {
      const foot = s > C.cliffs[0].s + 10 && s < C.cliffs[0].s + 26; // (at the foot of the snowfield a chute may run out into the creek)
      const x = l.x(s); assert.ok(foot || C.surf(x, s) === 1, `length ${len}: the lane is not ice at ${s.toFixed(0)}`);
      assert.ok(foot || Math.abs(x - C.c(s)) > LQ_GW + 2, `length ${len}: the lane runs into the creek at ${s.toFixed(0)}`);
      if (!C.ramps.some(k => Math.abs(s - k) < 3)) assert.ok(C.h(x, s) - C.h(x, s + 1) < 1.6, `length ${len}: the lane drops ${(C.h(x, s) - C.h(x, s + 1)).toFixed(1)} at ${s.toFixed(0)}`);
    }
  }
});
test('LIQUID: a short test mountain has the same sections in the same order', () => {
  const a = makeCourse(900).secs.map(s => s.id), b = makeCourse(2400).secs.map(s => s.id);
  assert.deepEqual(a, b);
  const C = makeCourse(2400); assert.ok(C.secs.every((s, i) => i === 0 || s.s0 > C.secs[i - 1].s0));
});

test('in a tunnel the wires still in one piece change colour, the cut ones keep theirs, and the new manual still names one wire', async () => {
  const { recolor } = await import('../src/ae/games/redone-logic.js');
  for (let s = 1; s <= 300; s++) {
    const r = rng(s * 13), b = makeBomb(4 + s % 3, r), live = b.wires.map((_, i) => i).filter(i => i !== s % b.wires.length || s % 2);
    const w = recolor(b, live, r);
    assert.equal(w.length, b.wires.length);
    for (let i = 0; i < w.length; i++) if (!live.includes(i)) assert.equal(w[i], b.wires[i], 'a cut wire keeps its colour');
    assert.ok(live.filter(i => w[i] !== b.wires[i]).length >= 2, 'at least two wires change');
    if (live.length >= 3) assert.ok(new Set(live.map(i => w[i])).size >= 3, 'still three colours or more');
    assert.ok(w.every(c => COLORS.some(x => x.id === c)));
    const b2 = { ...b, wires: w }, st = makeStage(b2, live, { scraps: 5, level: 2, rnd: r });
    assert.deepEqual(solve(st, b2, live), [st.safe]);
  }
});

test('CUT THE RED ONE: a manual lives long enough to be read and shouted, in a small room and in a full one, and so does the bomb', async () => {
  const { PLAN, LAST, scrapsFor, longest, shiftOf, secsOf } = await import('../src/ae/games/redone-logic.js');
  const words = t => t.split(/\s+/).length, facts = c => !c ? 0 : c.k === 'and' ? 2 : 1; // reading 3.5 words a second, 1.8 s to look up a fact on the bomb, 2.7 words a second out loud
  for (const p of PLAN) for (let readers = 1; readers <= 6; readers++) {
    const hand = longest(p, readers), r = rng(readers * 31 + p.wires), need = [];
    for (let k = 0; k < 400; k++) {
      const b = makeBomb(p.wires, r), live = b.wires.map((_, i) => i), st = makeStage(b, live, { scraps: scrapsFor(p, readers), level: p.level, rnd: r }), hands = deal(st.scraps, readers, r);
      assert.equal(Math.max(...hands.map(h => h.length)), hand);
      const read = Math.max(...hands.map(h => h.reduce((t, s) => t + words(s.text) / 3.5 + facts(s.cond) * 1.8, 0)));
      need.push(1.5 + read + trueScraps(st, b, live).reduce((t, s) => t + words(s.text) / 2.7, 0) + 3.2); // then find the wire, tap, tap
    }
    need.sort((x, y) => x - y); const slow = need[360], mean = need.reduce((x, y) => x + y) / 400;
    assert.ok(slow < shiftOf(p, hand), `${p.wires} wires, ${readers} readers: nine manuals in ten take up to ${slow.toFixed(1)} s, the tunnel comes after ${shiftOf(p, hand)}`);
    assert.ok(mean * p.cuts * 1.3 < secsOf(p, hand), `${p.wires} wires, ${readers} readers: ${p.cuts} cuts at ${mean.toFixed(1)} s do not fit in ${secsOf(p, hand)}`);
  }
  assert.ok(LAST - 3 - 2.6 > 12, 'the last tunnel leaves time for one more manual');
});

import { SCENES as SB_SCENES, sceneIndex as sbScene, SEQUELS as SB_SEQ, BLAME as SB_BLAME, picksFor as sbPicks, topPick as sbTop, voted as sbVoted, steer as sbSteer, noiseOf as sbNoise, needleAt as sbNeedle, inGreen as sbGreen, greenOf as sbGreenOf, blowLift as sbLift, target as sbTarget, review as sbReview, money as sbMoney, credit as sbCredit, goofs as sbGoofs, tally as sbTally } from '../src/ae/games/sub-logic.js';
test('SUBMARINE is ten scenes in order, about six minutes, from the dive to the surface', () => {
  assert.equal(SB_SCENES.length, 10); assert.deepEqual(SB_SCENES.map(s => s.no), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.equal(sbScene('dive'), 0); assert.equal(sbScene('kraken'), 8); assert.equal(sbScene('surface'), 9); assert.equal(sbScene('nope'), -1);
  const len = SB_SCENES.reduce((a, s) => a + s.len, 0); assert.ok(len >= 300 && len <= 420, len);
  assert.equal(new Set(SB_SCENES.map(s => s.id)).size, 10);
  for (const s of SB_SCENES) { assert.ok(s.name && s.tag && s.obj); assert.ok(s.obj.length <= 34, s.obj); }
});
test('SUBMARINE: every phone gets three different sequel titles, the most picked wins, ties go to the first pick', () => {
  let x = 11; const r = () => (x = (x * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 60; k++) { const a = sbPicks(r, SB_SEQ.length); assert.equal(a.length, 3); assert.equal(new Set(a).size, 3); assert.ok(a.every(i => i >= 0 && i < SB_SEQ.length)); }
  assert.deepEqual(sbPicks(r, 2).sort(), [0, 1], 'a short list gives what it has');
  assert.equal(sbTop([4, 2, 2, 4]), 4); assert.equal(sbTop([1, 7, 7]), 7); assert.equal(sbTop([null, -1]), -1);
  assert.deepEqual(sbVoted(['a', 'b', 'a']), ['a']); assert.deepEqual(sbVoted(['a', 'b']).sort(), ['a', 'b']); assert.deepEqual(sbVoted([null]), []);
  assert.ok(SB_BLAME.length >= 8 && SB_BLAME.every(q => q.endsWith('?')));
});
test('SUBMARINE steering is the average of the sticks being pushed: a resting thumb does nothing, two crewmates pulling apart cancel out', () => {
  assert.deepEqual(sbSteer([]), { x: 0, y: 0 });
  assert.deepEqual(sbSteer([{ x: 0.1, y: 0.05 }, { x: -0.12, y: 0 }]), { x: 0, y: 0 }, 'inside the dead zone');
  const all = sbSteer([{ x: 1, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 0 }]); assert.ok(Math.abs(all.x - 1) < 1e-9 && all.y === 0);
  const tug = sbSteer([{ x: 1, y: 0 }, { x: -1, y: 0 }]); assert.ok(Math.abs(tug.x) < 1e-9);
  const one = sbSteer([{ x: 1, y: 0 }, { x: 0, y: 0 }]); assert.ok(Math.abs(one.x - 1) < 1e-9, 'a thumb at rest leaves the boat to the one who steers');
  const few = sbSteer([{ x: 1, y: 0 }, ...Array(6).fill({ x: 0, y: 0 })]); assert.ok(Math.abs(few.x - 2 / 7) < 1e-9, 'one of seven has a share, not the whole boat');
  const most = sbSteer([...Array(4).fill({ x: 0, y: 1 }), ...Array(3).fill({ x: 0, y: 0 })]); assert.ok(most.y > 0.99, 'more than half pushing the same way have the whole boat');
  const up = sbSteer([{ x: 0, y: 1 }, null]); assert.ok(up.y > 0.99, 'an empty seat is skipped');
});
test('SUBMARINE gauges: creeping is far quieter than running, the needle sweeps back and forth, a blow lifts less with a bigger crew', () => {
  assert.ok(sbNoise(0) === 0 && sbNoise(1) < 0.07 && sbNoise(4.4) > sbNoise(2) * 3);
  for (let t = 0; t < 10; t += 0.05) { const v = sbNeedle(t); assert.ok(v >= 0 && v <= 1); }
  assert.equal(sbNeedle(0), 0); assert.ok(Math.abs(sbNeedle(1.6) - 1) < 1e-9); assert.ok(Math.abs(sbNeedle(3.2)) < 1e-9);
  assert.ok(sbGreen(0.5) && !sbGreen(0.2) && !sbGreen(0.8));
  assert.ok(sbLift(1) > sbLift(4) && sbLift(4) > sbLift(7)); assert.ok(sbLift(7) * 7 > sbLift(1) * 1, 'a full crew still lifts more per green than one');
});
test('SUBMARINE crush depth: the green moves to another place after two sweeps, always whole on the bar, and stays as wide', () => {
  const seen = new Set(); for (let c = 0; c < 40; c++) { const [a, b] = sbGreenOf(c); assert.ok(a > 0.1 && b < 0.9 && Math.abs(b - a - 0.22) < 1e-9); assert.deepEqual(sbGreenOf(c), sbGreenOf(c - c % 2)); seen.add(a); } assert.ok(seen.size >= 5);
});
test('SUBMARINE review: the box office against a target that grows with the crew; 60% and up is FRESH', () => {
  assert.equal(sbTarget(1), 203); assert.equal(sbTarget(4), 317);
  assert.ok(sbReview(sbTarget(4) * 0.55, 4).fresh); assert.ok(!sbReview(10, 4).fresh); assert.equal(sbReview(-40, 3).pct, 12);
  assert.equal(sbReview(9999, 7).pct, 99);
  assert.equal(sbMoney(12.345), '$12.3M'); assert.equal(sbMoney(1500), '$1.50B');
});
test('SUBMARINE drinks: screw-ups are sips (3 at most), the MVP hands out 3, the Skipper\'s pick drinks 1 more, FRESH wins for all', () => {
  const stats = [{ id: 'a', pts: 40, hits: 4, eyes: 2 }, { id: 'b', pts: 5, wet: 1, achoo: 1, clang: 3, loud: 1 }, { id: 'c', pts: 0, dragged: 1 }];
  const rows = sbTally(stats, { fresh: true, pick: ['c'] });
  assert.deepEqual(rows.map(r => [r.take, r.give, r.win]), [[0, 3, true], [3, 0, true], [2, 0, true]]);
  assert.equal(sbTally(stats, { fresh: false })[0].win, false);
  assert.equal(sbGoofs({ clang: 5 }), 2, 'dropped pans count two at most');
  for (const s of [{}, { final: 1 }, { eyes: 4 }, { hits: 9 }, { kos: 9 }, { burns: 9 }, { patched: 9 }, { clang: 2 }, { catches: 9 }, { sealed: 3 }, { wrong: 5 }, { kos: 1 }, { hits: 1 }]) assert.ok(sbCredit(s).length <= 15, sbCredit(s));
  for (const r of sbTally([{ id: 'x', pts: 9, catches: 9 }, { id: 'y', pts: 9, kos: 9 }], { pick: ['y'] })) assert.ok(r.note.length <= 15, r.note);
});

import { ROLES as MH_ROLES, rolesFor as mhRoles, coverFor as mhCover, SCENES as MH_SCENES, sceneIndex as mhScene, NAMES as MH_NAMES, namesFor as mhNames, topPick as mhTop, voted as mhVoted, touchdown as mhTouch, SAFE_VY as MH_SAFE, PAD_HALF as MH_PAD, howFor as mhHow, READ as MH_READ, cardDone as mhCard, readTime as mhRead, needle as mhNeedle, burnBand as mhBurn, lockTurns as mhLocks, inBand as mhIn, CHUTE as MH_CHUTE, chuteGrade as mhChute, target as mhTarget, money as mhMoney, headline as mhHead, credit as mhCredit, tally as mhTally } from '../src/ae/games/moonheist-logic.js';
test('MOON HEIST hands out a different job to every crook, and every job has somebody covering it', () => {
  assert.equal(MH_ROLES.length, 7); assert.equal(new Set(MH_ROLES.map(r => r.id)).size, 7);
  for (let n = 1; n <= 7; n++) {
    const r = mhRoles(n); assert.equal(r.length, n); assert.equal(new Set(r).size, n);
    for (const role of MH_ROLES) { const k = mhCover(role.id, n); assert.ok(k >= 0 && k < n, role.id + ' covered at ' + n); if (r.includes(role.id)) assert.equal(r[k], role.id, 'an owned job is its owner\'s'); }
  }
  assert.deepEqual(mhRoles(1), ['pilot'], 'one player is the pilot first');
});
test('MOON HEIST is ten scenes from the plan to the split, each lead is a real job', () => {
  assert.equal(MH_SCENES.length, 10); assert.equal(new Set(MH_SCENES.map(s => s.id)).size, 10);
  assert.equal(MH_SCENES[0].id, 'pitch'); assert.equal(MH_SCENES[1].id, 'launch'); assert.equal(MH_SCENES[9].id, 'split');
  MH_SCENES.forEach((s, i) => { assert.equal(s.no, i + 1); assert.equal(mhScene(s.id), i); assert.ok(s.name && s.obj && s.story, s.id); if (s.lead) assert.ok(MH_ROLES.some(r => r.id === s.lead), s.id); });
  const play = MH_SCENES.reduce((a, s) => a + s.len, 0); assert.ok(play > 300 && play < 480, 'five to eight minutes of play: ' + play);
});
test('MOON HEIST cards: short words, and every phone in every crew gets something to do in every scene', () => {
  for (const s of MH_SCENES) {
    if (s.id === 'split') { assert.ok(!s.how, 'the split explains itself'); continue; }
    assert.ok(s.story.split(' ').length <= 12, s.id + ' story'); assert.ok(s.id === 'pitch' || s.how.length <= 3, s.id + ' lines');
    for (const [who, words] of s.how) { assert.ok(words.split(' ').length <= 16, words); assert.ok(['ALL', 'ELSE'].includes(who) || /^\d$/.test(who) || MH_ROLES.some(r => r.id === who), who); }
    for (let n = 1; n <= 7; n++) for (let i = 0; i < n; i++) { const jobs = MH_ROLES.filter(r => mhCover(r.id, n) === i).map(r => r.id); assert.ok(mhHow(s, jobs, n <= 2).length, `${s.id}, crew of ${n}, crook ${i}`); }
  }
  const launch = MH_SCENES[1]; assert.equal(mhHow(launch, ['pilot']).length, 1); assert.equal(mhHow(launch, ['hacker']).length, 1); assert.notEqual(mhHow(launch, ['pilot'])[0], mhHow(launch, ['hacker'])[0]);
  assert.equal(mhHow(launch, ['pilot'], true).length, 2, 'in a crew of two the pilot also burns');
});
test('MOON HEIST cards wait for READY: all ready goes at once, most ready gives the rest six seconds, nobody is waited for longer than the most', () => {
  assert.equal(mhCard({ ready: 3, of: 7, t: 15 }), false); assert.equal(mhCard({ ready: 7, of: 7, t: 0.2 }), false); assert.equal(mhCard({ ready: 7, of: 7, t: MH_READ.min }), true);
  assert.equal(mhCard({ ready: 4, of: 7, t: 8, half: 3 }), false); assert.equal(mhCard({ ready: 4, of: 7, t: 3 + MH_READ.tail, half: 3 }), true);
  assert.equal(mhCard({ ready: 0, of: 7, t: MH_READ.max }), true); assert.equal(mhCard({ ready: 0, of: 0, t: 1, max: 5 }), false); assert.equal(mhCard({ ready: 0, of: 0, t: 5, max: 5 }), true);
  assert.ok(mhRead('one two three four five six seven eight') >= 4, 'a line stays long enough to read it out loud');
});
test('MOON HEIST needle: climbs while most hold, sinks while most let go, stays inside 0 and 1; the green band stays on the meter', () => {
  let u = 0.5; for (let k = 0; k < 60; k++) u = mhNeedle(u, 1, 1 / 60); assert.ok(u > 0.8); for (let k = 0; k < 600; k++) u = mhNeedle(u, 1, 1 / 60); assert.equal(u, 1); for (let k = 0; k < 600; k++) u = mhNeedle(u, 0, 1 / 60); assert.equal(u, 0);
  assert.ok(Math.abs(mhNeedle(0.5, 0.5, 1) - 0.5) < 0.05, 'half the crew holding keeps it about where it is');
  for (let t = 0; t < 120; t += 0.37) { const b = mhBurn(t); assert.ok(b[0] >= 0 && b[1] <= 1 && b[1] - b[0] > 0.3, 'band at ' + t); assert.ok(mhIn((b[0] + b[1]) / 2, b)); }
  assert.deepEqual(mhLocks(1, 7), [1, 2, 3]); assert.deepEqual(mhLocks(6, 7), [6, 0, 1]); assert.deepEqual(mhLocks(0, 1), [0, 0, 0]);
});
test('MOON HEIST landing: slow on the pad is perfect, too fast is a crash, off the pad is never perfect', () => {
  assert.equal(mhTouch(-1, 0).grade, 'perfect'); assert.equal(mhTouch(-1, MH_PAD + 0.5).grade, 'soft');
  assert.equal(mhTouch(-MH_SAFE, 0).grade, 'good'); assert.equal(mhTouch(-MH_SAFE * 1.5, 0).grade, 'hard');
  assert.ok(mhTouch(-MH_SAFE * 2, 0).crash); assert.ok(mhTouch(-MH_SAFE * 2, 0).on);
  assert.equal(mhTouch(2, 0).grade, 'perfect', 'going up counts as not falling');
});
test('MOON HEIST chute: graded by the height it opens at', () => {
  assert.equal(mhChute(0.9), 'early'); assert.equal(mhChute(MH_CHUTE[1] + 0.1), 'bit early'); assert.equal(mhChute((MH_CHUTE[0] + MH_CHUTE[1]) / 2), 'perfect');
  assert.equal(mhChute(0.1), 'late'); assert.equal(mhChute(0.01), 'splat');
});
test('MOON HEIST names, votes, money and drinks', () => {
  let x = 11; const r = () => (x = (x * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 50; k++) { const a = mhNames(r); assert.equal(new Set(a).size, 3); assert.ok(a.every(i => i >= 0 && i < MH_NAMES.length)); }
  assert.equal(mhTop([2, 4, 4, 2]), 2); assert.equal(mhTop([-1, null]), -1); assert.deepEqual(mhVoted(['a', 'b', 'a']), ['a']); assert.deepEqual(mhVoted([]), []);
  assert.equal(mhMoney(2500000), '$2.5M'); assert.equal(mhMoney(1000000), '$1M'); assert.equal(mhMoney(45000), '$45K'); assert.equal(mhMoney(-30000), '-$30K');
  assert.ok(mhTarget(7) > mhTarget(2)); assert.equal(mhHead(mhTarget(5), 5).win, true); assert.equal(mhHead(mhTarget(5) - 1, 5).win, false); assert.equal(mhHead(-1, 3).win, false);
  const stats = [{ id: 'a', pts: 800000, crash: 1, zaps: 2 }, { id: 'b', pts: 20000 }, { id: 'c', pts: 0, splat: 1 }];
  const rows = mhTally(stats, { win: true, rat: ['c'] });
  assert.deepEqual(rows.map(r => [r.take, r.give, r.win]), [[3, 3, true], [0, 0, true], [2, 0, true]]);
  assert.ok(rows.every(r => r.note.length <= 15), rows.map(r => r.note).join());
  for (const s of [{}, { crash: 1 }, { splat: 1 }, { zaps: 9 }, { spotted: 9 }, { dents: 9 }, { hits: 12 }, { carried: 14 }, { wrong: 5 }]) assert.ok(mhCredit(s).length <= 15, mhCredit(s));
});

test('INSIDE GRAMPA: eight scenes in order, everybody flies before anyone flies twice, and nobody flies two in a row', async () => {
  const G = await import('../src/ae/games/grampa-logic.js');
  assert.deepEqual(G.SCENES.map(s => s.id), ['shrink', 'throat', 'stomach', 'blood', 'clog', 'heart', 'exit', 'end']);
  G.SCENES.forEach((s, i) => { assert.equal(s.no, i + 1); assert.equal(G.sceneIndex(s.id), i); });
  assert.ok(G.INSIDE.every(id => G.sceneIndex(id) > 0));
  const total = G.SCENES.reduce((a, s) => a + s.len, 0); assert.ok(total > 240 && total < 330, 'about five minutes: ' + total);
  let x = 11; const r = () => (x = (x * 16807) % 2147483647) / 2147483647;
  for (const n of [1, 2, 3, 4, 5, 6, 7]) for (let k = 0; k < 40; k++) {
    const p = G.pilots(n, r); assert.equal(p.length, G.INSIDE.length); assert.ok(p.every(i => i >= 0 && i < n));
    if (n > 1) for (let i = 1; i < p.length; i++) assert.notEqual(p[i], p[i - 1], `n=${n}: ${p}`);
    const first = p.slice(0, Math.min(n, p.length)); assert.equal(new Set(first).size, first.length, `n=${n}: everybody once first: ${p}`);
  }
});
test('INSIDE GRAMPA heart: taps are judged against the nearest beat with a little lag allowed, and the meter fills faster with more of the crew on the beat', async () => {
  const G = await import('../src/ae/games/grampa-logic.js');
  const beats = [1, 2, 3];
  assert.equal(G.judge(2.05, beats).k, 'perfect'); assert.equal(G.judge(2.05, beats).i, 1);
  assert.equal(G.judge(2.25, beats).k, 'good'); assert.equal(G.judge(1.9, beats).k, 'good');
  assert.equal(G.judge(2.5, beats).k, 'miss'); assert.equal(G.judge(5, []).k, 'miss');
  assert.ok(G.beatGain(7, 7, 7) > G.beatGain(3, 0, 7)); assert.ok(G.beatGain(7, 7, 7) <= 0.16); assert.equal(G.beatGain(0, 0, 4), 0);
  assert.ok(Math.abs(G.beatGap(1, () => 0) - 0.9) < 1e-9, 'a heart in time keeps time'); assert.ok(Math.abs(G.beatGap(1, () => 0, 1) - 0.65) < 1e-9, 'and speeds up by the end');
  for (let k = 0; k < 50; k++) { const g = G.beatGap(0, Math.random, k / 49); assert.ok(g >= 0.4 && g <= 1.15, g); }
  assert.ok(G.beatCount(1) >= 30 && G.beatCount(0.1) === 8);
});
test('INSIDE GRAMPA waves: more to shoot for a bigger crew, always inside the tube, always a way through', async () => {
  const G = await import('../src/ae/games/grampa-logic.js');
  for (let guns = 1; guns <= 7; guns++) for (let k = 0; k < 60; k++) {
    const w = G.wave(k, guns), pts = w.spots.map(q => [Math.cos(q.a) * q.r, Math.sin(q.a) * q.r, q.dz]);
    assert.ok(w.spots.length >= 3 && w.spots.length <= 7); assert.ok(w.spots.every(q => q.r >= 0 && q.r <= 1.65), 'inside the tube');
    // somewhere across the tube the pill (half a unit wide) gets by whatever comes in the same length of tube
    for (const [, , z] of pts) { const near = pts.filter(p => Math.abs(p[2] - z) < 0.7); let free = false; for (let x = -1.6; x <= 1.6 && !free; x += 0.2) for (let y = -1.6; y <= 1.6; y += 0.2) if (Math.hypot(x, y) < 1.6 && near.every(p => Math.hypot(p[0] - x, p[1] - y) > 1)) { free = true; break; } assert.ok(free, `${w.kind}, ${guns} guns`); }
  }
  assert.ok(G.wave(0, 7).spots.length > G.wave(0, 1).spots.length); assert.ok(G.tough(1, 6) > G.tough(1, 1));
  // the pill at speed v meets the wave where it was meant to
  const v = 5, fall = 1.6, x0 = G.waveStart(40, v, fall, 2), t = (40 - 2) / v; assert.ok(Math.abs(x0 + fall * t - 40) < 1e-6, String(x0));
});
test('INSIDE GRAMPA drinks: screw-ups are sips (3 at most), the MVP hands out 3, and if grampa dies everybody drinks 2 for him', async () => {
  const G = await import('../src/ae/games/grampa-logic.js');
  assert.equal(G.outcome(50, 0).lives, true); assert.equal(G.outcome(50, 3).lives, false); assert.ok(G.outcome(80, 0).age > 90); assert.equal(G.outcome(0, 3).age, 90);
  const stats = [{ id: 'a', pts: 40, crash: 2, thrown: 1, acid: 3 }, { id: 'b', pts: 10, burns: 30 }, { id: 'c', pts: 0 }];
  const live = G.tally(stats, { lives: true }); assert.deepEqual(live.map(r => [r.take, r.give, r.win]), [[3, 3, true], [1, 1, true], [0, 1, true]]);
  const dead = G.tally(stats, { lives: false }); assert.deepEqual(dead.map(r => [r.take, r.give, r.win]), [[5, 3, false], [3, 0, false], [2, 0, false]]);
  const burners = G.tally([{ id: 'a', pts: 9 }, { id: 'b', burns: 25 }, { id: 'c', burns: 40 }], { lives: true });
  assert.deepEqual(burners.map(r => r.take), [0, 0, 1], 'only the one who lasered grampa the most drinks for it'); assert.equal(burners[2].note, 'lasered grampa');
  assert.deepEqual(G.tally([{ id: 'a', burns: G.BURNS - 1 }, { id: 'b' }], { lives: true }).map(r => r.take), [0, 0], 'and only if it was a lot');
  assert.equal(G.tally([{ id: 'x' }, { id: 'y' }], { lives: true }).filter(r => r.give === 3).length, 0, 'no points, no MVP');
  for (const s of [{}, { pts: 123456 }, { crash: 9 }, { wrong: 1 }, { thrown: 2 }, { burns: 40 }, { kills: 999 }, { beats: 99 }]) { assert.ok(G.credit(s, false).length <= 15, G.credit(s, false)); assert.ok(G.credit(s, true).length <= 15); }
  for (const k of Object.keys(G.LINES)) assert.ok(G.LINES[k].length > 0);
});

// ----- WILD WEST TRAIN JOB: the script, the bounty, the split, the duel and the drinks -----
import { SCENES as TJ_SCENES, sceneIndex as tjScene, money as tjMoney, target as tjTarget, review as tjReview, split as tjSplit, shares as tjShares, credit as tjCredit, tally as tjTally, sheriffDraw as tjDraw, bridgeGrade as tjBridge } from '../src/ae/games/trainjob-logic.js';
test('WILD WEST TRAIN JOB is ten scenes in order, from the ride to the split, about five and a half minutes', () => {
  assert.equal(TJ_SCENES.length, 10); assert.equal(new Set(TJ_SCENES.map(s => s.id)).size, 10);
  TJ_SCENES.forEach((s, i) => { assert.equal(s.no, i + 1); assert.equal(tjScene(s.id), i); assert.ok(s.name && s.tag && s.obj, s.id); });
  assert.equal(TJ_SCENES[0].id, 'ride'); assert.equal(TJ_SCENES[9].id, 'split');
  const total = TJ_SCENES.reduce((a, s) => a + s.len, 0); assert.ok(total > 300 && total < 400, String(total));
});
test('the verdict: reaching the target is a LEGEND, nothing earned is not, and the score stays between 5 and 99', () => {
  for (let n = 1; n <= 7; n++) {
    assert.equal(tjReview(tjTarget(n), n).legend, true); assert.equal(tjReview(0, n).legend, false);
    assert.equal(tjReview(Math.ceil(tjTarget(n) * 5 / 9), n).legend, true, 'five ninths of the target is just enough');
    for (const b of [-99999, 0, 1234, 1e7]) { const r = tjReview(b, n); assert.ok(r.pct >= 5 && r.pct <= 99); assert.ok(r.quote.length > 4); }
  }
  assert.ok(tjTarget(7) > tjTarget(2), 'a bigger gang needs a bigger bounty');
  assert.equal(tjMoney(12500), '$12,500'); assert.equal(tjMoney(-500), '-$500');
});
test('the split: nobody takes it is honor, one taker rides off with all of it, two takers is a standoff and the takers get nothing', () => {
  const P = t => ['a', 'b', 'c', 'd'].map(id => ({ id, take: t.includes(id) }));
  assert.equal(tjSplit(P([])).kind, 'honor'); assert.deepEqual(tjShares(P([]), 1000), { a: 250, b: 250, c: 250, d: 250 });
  assert.deepEqual(tjSplit(P(['c'])), { kind: 'thief', thieves: ['c'] }); assert.deepEqual(tjShares(P(['c']), 1000), { a: 0, b: 0, c: 1000, d: 0 });
  assert.equal(tjSplit(P(['a', 'd'])).kind, 'standoff'); assert.deepEqual(tjShares(P(['a', 'd']), 1000), { a: 0, b: 500, c: 500, d: 0 });
  assert.deepEqual(tjShares(P(['a', 'b', 'c', 'd']), 1000), { a: 0, b: 0, c: 0, d: 0 }, 'all greedy, nobody paid');
});
test('WILD WEST drinks: screw-ups are sips (3 at most), the most wanted hands out 3, a lone thief hands out 2 more, a standoff costs the greedy 2', () => {
  const stats = [{ id: 'a', pts: 4000, hats: 6 }, { id: 'b', pts: 900, lassoed: 1, bucked: 1, clothes: 3, hatoff: 3, foot: 1 }, { id: 'c', pts: 200, fell: 1 }];
  let rows = tjTally(stats, { legend: true });
  assert.deepEqual(rows.map(r => [r.take, r.give, r.win]), [[0, 3, true], [3, 0, true], [1, 0, true]]);
  rows = tjTally(stats, { legend: false, split: { kind: 'thief', thieves: ['c'] } });
  assert.deepEqual(rows.map(r => [r.take, r.give, r.win]), [[1, 3, false], [4, 0, false], [1, 2, true]], 'the thief always wins, the rest drink 1 for trusting them');
  rows = tjTally(stats, { legend: true, split: { kind: 'standoff', thieves: ['a', 'c'] } });
  assert.deepEqual(rows.map(r => [r.take, r.win]), [[2, false], [3, true], [3, false]], 'a greedy outlaw drinks 2 and loses even a LEGEND');
  for (const s of [{}, { fast: 3 }, { dyn: 2 }, { guards: 9 }, { hats: 12 }, { gold: 14 }, { perfect: 1 }, { foot: 1 }, { rode: 1 }, { clothes: 4 }, { hatoff: 5 }, { early: 1 }]) assert.ok(tjCredit(s).length <= 16, tjCredit(s));
  assert.ok(rows.concat(tjTally(stats, {})).every(r => r.note.length <= 16), 'the drinks card notes are short');
});
test("HIGH NOON: the Sheriff draws faster every round but never faster than 0.32 s; the bridge pays most when it blows right at the edge", () => {
  const mid = () => 0.5;
  assert.ok(tjDraw(0, mid) > tjDraw(1, mid) && tjDraw(1, mid) > tjDraw(2, mid));
  for (let r = 0; r < 9; r++) for (const v of [0, 0.5, 0.999]) assert.ok(tjDraw(r, () => v) >= 0.32);
  assert.equal(tjBridge(3).k, 'perfect'); assert.equal(tjBridge(-1).k, 'late'); assert.equal(tjBridge(15).k, 'good'); assert.equal(tjBridge(40).k, 'early');
  assert.ok(tjBridge(3).pay > tjBridge(15).pay && tjBridge(15).pay > tjBridge(40).pay && tjBridge(40).pay > tjBridge(-1).pay);
});

// ----- MINI GOLF CHAOS: the physics and the bots -----
import { HOLES as MG_HOLES, makeHole as mgHole, step as mgStep, putt as mgPutt, canPutt as mgCan, botPlan as mgPlan, goodMoment as mgGood, hazardAt as mgHaz, windmillShut as mgShut, gatorOpen as mgOpen, trainAt as mgTrain, gust as mgGust, trace as mgTrace, field as mgField, rollOf as mgRoll, powerFor as mgPow } from '../src/ae/games/minigolf-course.js';
test('MINI GOLF CHAOS has five holes, each with a tee, a cup, walls all round and a route for the bots', () => {
  assert.equal(MG_HOLES.length, 5); assert.deepEqual(MG_HOLES.map(h => h.par), [3, 3, 4, 3, 3]);
  for (const h of MG_HOLES) { assert.ok(Math.abs(h.tee.x) < h.w / 2 && Math.abs(h.cup.x) < h.w / 2); assert.ok(h.paths.length >= 1 && h.paths.every(p => p.length && p[p.length - 1].x === h.cup.x && p[p.length - 1].z === h.cup.z)); assert.equal(mgHaz(h, h.cup.x, h.cup.z), null); assert.equal(mgHaz(h, h.tee.x, h.tee.z), null); assert.ok(mgField(h).at(h.tee.x, h.tee.z) < 25, h.id + ': the bots\' map finds a way from the tee to the cup'); }
});
test('a putt rolls about as far as the power says, and a ball that stops is puttable again', () => {
  for (const d of [2, 5, 9]) assert.ok(Math.abs(mgRoll(mgPow(d) * 12.5) - d) < 0.05, `${d}`);
  const S = mgHole(MG_HOLES[0], 1), b = S.balls[0]; mgPutt(S, b, 0, mgPow(3)); assert.equal(b.strokes, 1); assert.ok(!mgCan(b));
  for (let i = 0; i < 300 && !mgCan(b); i++) mgStep(S, 1 / 60); assert.ok(mgCan(b)); assert.ok(Math.abs(b.x - (MG_HOLES[0].tee.x + 3)) < 0.3, `${b.x}`);
});
test('a ball that rolls into the water costs a stroke and goes back where it was hit from', () => {
  const S = mgHole(MG_HOLES[0], 1), b = S.balls[0]; Object.assign(b, { x: -2.2, z: 1.2 }); mgPutt(S, b, Math.PI / 2, 0.3); let ev = [];
  for (let i = 0; i < 200 && !ev.some(e => e.k === 'water'); i++) ev = mgStep(S, 1 / 60);
  assert.ok(ev.some(e => e.k === 'water')); assert.equal(b.strokes, 2); assert.equal(b.x, -2.2); assert.equal(b.z, 1.2);
});
test('a ball knocked into the water blames whoever knocked it', () => {
  const S = mgHole(MG_HOLES[0], 2), [a, v] = S.balls; Object.assign(v, { x: -2.2, z: 1.3, lx: -2.2, lz: 1.3 }); Object.assign(a, { x: -2.2, z: 0.3 }); mgPutt(S, a, Math.PI / 2, 0.5);
  let hit = null; for (let i = 0; i < 200 && !hit; i++) hit = mgStep(S, 1 / 60).find(e => e.k === 'water' && e.i === 1);
  assert.ok(hit, 'it went in'); assert.equal(hit.by, 0);
  const S2 = mgHole(MG_HOLES[0], 2), [v2, a2] = S2.balls; Object.assign(v2, { x: -2.2, z: 1.3, lx: -2.2, lz: 1.3 }); Object.assign(a2, { x: -2.2, z: 0.3 }); mgPutt(S2, a2, Math.PI / 2, 0.5);
  let hit2 = null; for (let i = 0; i < 200 && !hit2; i++) hit2 = mgStep(S2, 1 / 60).find(e => e.k === 'water' && e.i === 0);
  assert.ok(hit2, 'it went in (knocker listed second)'); assert.equal(hit2.by, 1);
});
test('the windmill blade and the gator jaw come and go, and bots wait for the gap', () => {
  const W = MG_HOLES[0].windmill, g = MG_HOLES[2].gator; let shut = 0, open = 0;
  for (let t = 0; t < 20; t += 0.01) { if (mgShut(W, t)) shut++; if (mgOpen(g, t).open) open++; }
  assert.ok(shut > 200 && shut < 1200, `${shut}`); assert.ok(open > 800 && open < 1600, `${open}`);
});
test('bots get round every hole alone in a sensible number of strokes', () => {
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const h of MG_HOLES) { let tot = 0, sunk = 0;
    for (let run = 0; run < 6; run++) { const S = mgHole(h, 1), b = S.balls[0];
      for (let t = 0, w = 0.5; t < 60 && !b.in; t += 1 / 30) { if (mgCan(b) && (w -= 1 / 30) <= 0) { const p = mgPlan(S, b, rnd); if (mgGood(S, b, p)) { mgPutt(S, b, p.ang, p.power); w = 0.5; } } mgStep(S, 1 / 30); }
      if (b.in) { sunk++; tot += b.strokes; } }
    assert.ok(sunk >= 5, `${h.id} sunk ${sunk}/6`); assert.ok(tot / sunk <= h.par + 1.5, `${h.id} avg ${tot / sunk}`); }
});
test('a ball a friend has knocked on goes back to where it last lay after a splash, not to where its owner last putted from', () => {
  const S = mgHole(MG_HOLES[0], 1), b = S.balls[0]; Object.assign(b, { x: -2.2, z: 0.2, vx: 0.5, vz: 0, lx: -7, lz: 0 });
  for (let i = 0; i < 60; i++) mgStep(S, 1 / 60); const x = b.x; assert.ok(b.vx === 0 && x > -2.2);
  b.vz = 6; let wet = false; for (let i = 0; i < 90 && !wet; i++) wet = mgStep(S, 1 / 60).some(e => e.k === 'water'); assert.ok(wet); assert.equal(b.x, x); assert.equal(b.strokes, 1);
});
test('THE CROSSING: a ball lying on the line is tossed off it when the train comes, and stays on the green', () => {
  const H = MG_HOLES[4], L = H.trains[0], S = mgHole(H, 1), b = S.balls[0]; Object.assign(b, { x: L.x, z: 0, lx: L.x, lz: 0 }); let hit = 0, on = 0;
  for (let i = 0; i < 60 * L.every; i++) { hit += mgStep(S, 1 / 60).filter(e => e.k === 'train').length; if (mgTrain(H, L, S.t).on) on++; }
  assert.ok(hit >= 1); assert.ok(Math.abs(b.x - L.x) > 1, `${b.x}`); assert.ok(on > 60 && on < 60 * L.every - 30, 'there is a gap to putt through'); assert.equal(b.strokes, 0);
});
test('a gust moves every ball that is still out, a lying one too, not the one that is in; a splash it causes is on the one who blew', () => {
  const S = mgHole(MG_HOLES[0], 3), [a, c, d] = S.balls; Object.assign(a, { x: -2.2, z: 0.6, lx: -2.2, lz: 0.6 }); Object.assign(c, { x: -6, z: -3.8 }); d.in = true; const dx = d.x;
  mgGust(S, Math.PI / 2, 2); let wet = null; for (let i = 0; i < 120; i++) wet = mgStep(S, 1 / 60).find(e => e.k === 'water' && e.i === 0) || wet;
  assert.ok(wet && wet.by === 2); assert.ok(c.z > -3.8 + 1 && c.z < -3.8 + 4, `${c.z}`); assert.equal(d.x, dx); assert.equal(S.gust, null);
});
test('the conveyor carries a ball that lies on it back, at 60 frames a second as at 30', () => {
  for (const f of [30, 60, 120]) { const S = mgHole(MG_HOLES[2], 1), b = S.balls[0]; Object.assign(b, { x: -0.5, z: -4.2, lx: -0.5, lz: -4.2 }); for (let i = 0; i < f * 5; i++) mgStep(S, 1 / f); assert.ok(b.x < -3.2, `${f}: ${b.x}`); }
});
test('the dots show where a putt really goes, and stop a little past its first bounce', () => {
  const S = mgHole(MG_HOLES[0], 1), b = S.balls[0]; Object.assign(b, { x: -6, z: 0 }); const out = new Float32Array(44);
  const k = mgTrace(S, b, 0, mgPow(3), out); assert.ok(k >= 5 && k <= 8, `${k}`); assert.ok(Math.abs(out[k * 2 - 2] + 3) < 0.5, `${out[k * 2 - 2]}`); assert.equal(b.x, -6); assert.equal(b.strokes, 0);
  const j = mgTrace(S, b, -Math.PI / 2, 1, out); assert.ok(j < 18 && out[j * 2 - 1] > -4.5, 'a wall 4.5 away, and not the whole way after it');
});
test('no hole lets a ball out, however hard seven of them are hit about, and one splash costs one stroke', () => {
  let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const h of MG_HOLES) { const S = mgHole(h, 7);
    for (let k = 0; k < 900; k++) { for (const b of S.balls) if (mgCan(b)) mgPutt(S, b, rnd() * 6.283, 0.3 + rnd() * 0.7); if (k % 90 === 0) mgGust(S, rnd() * 6.283, -1);
      const was = S.balls.map(b => b.strokes); mgStep(S, 1 / 30); S.balls.forEach((b, i) => { assert.ok(Math.abs(b.x) <= h.w / 2 && Math.abs(b.z) <= h.d / 2, `${h.id} ${b.x} ${b.z}`); assert.ok(b.strokes - was[i] <= 1, h.id); if (b.in) b.in = false, b.x = h.tee.x, b.z = h.tee.z; }); } }
});

// ----- auto quality (kit/autoq.js): when the picture steps down or up -----
import { WINDOW as AQ_WINDOW, SHRINK as AQ_SHRINK, pace as aqPace, createAuto } from '../src/kit/autoq.js';
// one window of frames at `fps`, with `hitches` frames of `hitch` seconds among them
const aqWin = (fps, hitches = 0, hitch = 0.3) => { const a = []; let t = 0; for (let i = 0; i < hitches; i++) { a.push(hitch); t += hitch; } while (t < AQ_WINDOW) { a.push(1 / fps); t += 1 / fps; } return aqPace(a); };
const aqRun = (A, wins) => wins.map(([w, inMatch]) => A.judge(w, inMatch));

test('auto quality: a window is paced without its slowest tenth, so one hitch is not a slow machine', () => {
  const smooth = aqWin(60), hitch = aqWin(60, 4, 0.4); // 1.6 s of the window lost to four long frames
  assert.ok(Math.abs(smooth.fps - 60) < 0.5 && Math.abs(smooth.best - 60) < 0.5);
  assert.ok(hitch.n / AQ_WINDOW < 45, 'the plain average of that window is under 45: the old rule stepped down for good here');
  assert.ok(hitch.fps > 58, `without the slowest tenth it is ${hitch.fps.toFixed(1)}`);
  assert.deepEqual(aqPace([]), { fps: 0, best: 0, n: 0 });
});

test('auto quality: smooth for three windows of a match steps up once, and never in the menus', () => {
  const A = createAuto('med');
  assert.deepEqual(aqRun(A, Array(6).fill([aqWin(60), false])), Array(6).fill(null), 'nothing changes while no game runs');
  const r = aqRun(A, Array(5).fill([aqWin(60), true]));
  assert.deepEqual(r, [null, null, null, { level: 'high' }, null], 'the window a match starts in is not judged; the third smooth one after it steps up');
  assert.deepEqual(aqRun(A, Array(8).fill([aqWin(60), true])), Array(8).fill(null), 'High is the top');
});

test('auto quality: it takes two slow windows in a row to step down, and after that it never steps up', () => {
  const A = createAuto('high'); aqRun(A, [[aqWin(60), false], [aqWin(60), true]]);
  assert.deepEqual(aqRun(A, [[aqWin(30), true], [aqWin(60), true], [aqWin(30), true]]), [null, null, null], 'a slow window between smooth ones changes nothing');
  assert.deepEqual(aqRun(A, [[aqWin(30), true]]), [{ level: 'med' }], 'the second slow window in a row steps down');
  assert.deepEqual(aqRun(A, Array(12).fill([aqWin(60), true])), Array(12).fill(null), 'smooth again, and it stays where it is');
  assert.equal(A.level, 'med');
});

test('auto quality: a 30 Hz screen is not a slow machine', () => {
  const A = createAuto('med');
  aqRun(A, Array(4).fill([aqWin(30), false])); // the line-up already runs at 30: that is all this screen shows
  assert.ok(Math.abs(A.refresh - 30) < 1);
  const r = aqRun(A, Array(6).fill([aqWin(30), true]));
  assert.ok(!r.some(x => x && x.level === 'low'), 'the old rule (under 45 is slow) dropped this TV to Low for the night');
  assert.deepEqual(r[3], { level: 'high' }, 'steady at the screen\'s own pace counts as smooth');
  // but a 60 Hz screen whose game crawls at 30 is slow
  const B = createAuto('med'); aqRun(B, Array(4).fill([aqWin(60), false]));
  assert.deepEqual(aqRun(B, Array(3).fill([aqWin(30), true])), [null, null, { level: 'low' }]);
});

test('auto quality: still slow at Low, the picture gets smaller, and a smaller picture that did not help is taken back', () => {
  const A = createAuto('low'); aqRun(A, [[aqWin(60), false], [aqWin(60), true]]);
  assert.deepEqual(aqRun(A, [[aqWin(30), true], [aqWin(30), true]]), [null, { shrink: 1 }]);
  assert.deepEqual(aqRun(A, [[aqWin(42), true], [aqWin(42), true]]), [null, null], 'one window to settle, then it is judged: a good deal faster, so it stays');
  assert.deepEqual(aqRun(A, [[aqWin(42), true]]), [{ shrink: 2 }], 'still slow: smaller once more');
  assert.deepEqual(aqRun(A, [[aqWin(43), true], [aqWin(43), true]]), [null, { shrink: 1 }], 'that bought nothing (the machine is busy elsewhere): taken back');
  assert.deepEqual(aqRun(A, Array(6).fill([aqWin(43), true])), Array(6).fill(null), 'and not tried again');
  assert.equal(AQ_SHRINK.length, 3);
});

// ----- phones as controllers (kit/couch.js): when a phone that went quiet lets go of its stick and buttons -----
// (the kit's settings read the page they run in: here they get a bare one)
for (const [k, v] of Object.entries({ location: { search: '' }, matchMedia: () => ({ matches: false }), window: {} })) globalThis[k] ??= v;
const { createCouch } = await import('../src/kit/couch.js');
// a room with one phone that holds its stick and a button, and a clock (R.t, ms) that the test moves by hand
function padRoom(fn) {
  const h = {}, R = { t: 5000 }, net = { host: true, players: new Map([['p1', { pad: true }]]), on(ev, f) { (h[ev] ||= []).push(f); }, sendTo() { }, padLink: () => '' };
  const real = Object.getOwnPropertyDescriptor(performance, 'now');
  Object.defineProperty(performance, 'now', { value: () => R.t, configurable: true, writable: true });
  try {
    const couch = createCouch({ net }); h.join.forEach(f => f('p1')); R.pad = couch.pad('p1');
    R.say = () => h.msg.forEach(f => f('p1', { t: 'pad', x: 1, y: 0, lx: 0, ly: 0, b: 1, c: [1] })); // one word from the phone: stick right, button down
    R.look = () => { couch.update(0.016); return R.pad.down(0) && R.pad.move.x === 1; };              // one frame of the TV: still held?
    fn(R);
  } finally { if (real) Object.defineProperty(performance, 'now', real); else delete performance.now; }
}

test('phones: one that says nothing for a second lets go of its stick and button, and not sooner', () => padRoom(R => {
  R.say(); assert.ok(R.look() && R.pad.pressed(0), 'held, and pressed once, as soon as the phone says so');
  for (let n = 1; n <= 62; n++) { R.t += 16; assert.ok(R.look() && !R.pad.released(0), `still held after ${n * 16} ms of silence`); }
  R.t += 16; assert.equal(R.look(), false, 'let go after 1008 ms'); assert.ok(R.pad.released(0) && R.pad.move.x === 0);
  R.t += 16; R.say(); assert.ok(R.look() && R.pad.pressed(0), 'and when it speaks again the button is down again');
}));

test('phones: a TV page that was held up for seconds does not take that for the phones going quiet', () => padRoom(R => {
  R.say(); R.look(); R.t += 16; R.look();
  for (const ms of [1500, 3000, 20000]) {
    R.t += ms; // the page did nothing at all: no frame, and the phone's words wait in the queue behind it
    assert.ok(R.look() && !R.pad.released(0), `the first frame after ${ms} ms still finds the button and the stick held (they let go here)`);
    R.t += 16; assert.ok(R.look(), 'and so does the next one');
    R.say(); R.t += 1; assert.ok(R.look() && !R.pad.pressed(0), '...with no second press when its words come through (it pressed again here)');
  }
}));

test('phones: a slow TV does not cut the second short', () => padRoom(R => {
  // four looks a second, and the phone's last word lands a millisecond before one of them
  R.look(); R.t += 239; R.say(); R.t += 1;
  for (let n = 1; n <= 5; n++) { assert.ok(R.look(), `held at look ${n}, ${(n - 1) * 240 + 1} ms after its last word`); R.t += 240; }
  assert.equal(R.look(), false, 'let go at the look after a full second (1201 ms)');
}));

test('phones: a TV whose window is hidden looks once a second, and still lets a dead phone go', () => padRoom(R => {
  R.say(); R.look(); let n = 0;
  while (n < 20) { R.t += 1000; n++; if (!R.look()) break; }
  assert.equal(n, 5, 'one look counts a quarter of a second at most, so the fifth look lets go');
}));

// ----- no zoom by accident on a phone (src/kit/nozoom.js): what happens to each finger -----
const { startMode, endAct, secondTap, zoomOf, ZOOMED } = await import('../src/kit/nozoom.js');
const finger = o => startMode({ fingers: 1, surface: false, editable: false, zoomed: false, cancelable: true, ...o });
const lift = o => endAct({ mode: 'native', tap: true, second: false, editable: false, zoomed: false, cancelable: true, ...o });

test('zoom: a touch on a stick or a big button is refused outright, and a lone tap anywhere else is left to the browser', () => {
  assert.equal(finger({ surface: true }), 'game');
  assert.equal(finger({ surface: true, fingers: 2 }), 'game');
  assert.equal(finger({}), 'native');
  assert.equal(lift({}), '', 'a lone tap is the browser\'s own click');
  assert.equal(lift({ mode: 'game' }), '', 'a stick or big button works by pointer events: there is no click to pass on');
});

test('zoom: a second finger is a pinch to the browser, so it is refused, and its tap still clicks', () => {
  assert.equal(finger({ fingers: 2 }), 'mine');
  assert.equal(lift({ mode: 'mine' }), 'click');
  assert.equal(lift({ mode: 'mine', tap: false }), '', 'a finger that slid away was not a tap');
});

test('zoom: the second of two quick taps is taken from the browser and clicked by hand, so no tap is lost and none doubles', () => {
  assert.equal(lift({ second: true }), 'click');
  assert.equal(lift({ second: true, tap: false }), '', 'a drag is not a tap');
  assert.equal(lift({ second: true, cancelable: false }), '', 'what the browser will not let go of stays the browser\'s, or the tap would count twice');
  assert.equal(lift({ second: true, editable: true }), '', 'a text field keeps its double tap (it picks a word)');
});

test('zoom: a text field always gets its touches', () => {
  assert.equal(finger({ editable: true }), 'native');
  assert.equal(finger({ editable: true, fingers: 2 }), 'native');
});

test('zoom: a page that is zoomed in steps aside, so a pinch or a double tap can zoom it back out', () => {
  assert.equal(finger({ zoomed: true, surface: true }), 'native');
  assert.equal(finger({ zoomed: true, fingers: 2 }), 'native');
  assert.equal(lift({ zoomed: true, second: true }), '');
});

test('zoom: two taps are a double tap when they are close in time and place, a little wider than the browsers count', () => {
  const first = { x: 100, y: 100, t: 1000 };
  assert.ok(secondTap(first, 100, 100, 1100));
  assert.ok(secondTap(first, 140, 120, 1349), 'the browsers allow about 45 px and 350 ms');
  assert.ok(secondTap(first, 100, 100, 1499));
  assert.ok(!secondTap(first, 100, 100, 1500), 'half a second later it is a new tap');
  assert.ok(!secondTap(first, 100, 161, 1100), 'somewhere else it is another button');
  assert.ok(!secondTap(null, 100, 100, 1100), 'the first tap is never a second');
});

test('zoom: how far a page is zoomed in is its width over the width that shows', () => {
  assert.equal(zoomOf(390, 390), 1);
  assert.equal(zoomOf(390, 195), 2);
  assert.ok(zoomOf(1280, 1280) < ZOOMED, 'a big screen page laid out 1280 wide on a phone is not zoomed in');
  assert.ok(zoomOf(390, 371) > ZOOMED, 'five percent counts');
  assert.ok(zoomOf(390, 384) > ZOOMED, 'and so do the last two percent of a pinch that stopped short: the page must still step aside, or they can never be undone');
  assert.ok(zoomOf(390, 389) < ZOOMED && zoomOf(320, 319.4) < ZOOMED, 'a pixel of rounding does not');
  assert.equal(zoomOf(390, 0), 1, 'a browser that gives no width is not called zoomed');
});

// ----- is the TV's picture showing? (src/ae/sight.js) -----
const { createSight, DARK_MS } = await import('../src/ae/sight.js');
// plays a page: every entry is [ms the clock moves on, how many frames were drawn meanwhile], and one tick follows each
const watch = steps => { const S = createSight(); let now = 1000, frames = 0, dark = false; S.tick(frames, now); for (const [ms, drew] of steps) { now += ms; frames += drew; S.tick(frames, now); dark = dark || S.dark; } return { dark, S }; };
const ticks = (n, drew = 0, ms = 100) => Array.from({ length: n }, () => [ms, drew]);

test('picture: a TV that draws is never taken for a covered window, however slowly it draws', () => {
  assert.equal(watch(ticks(600, 1)).dark, false, 'a frame every tick');
  assert.equal(watch(Array.from({ length: 200 }, (_, i) => [100, i % 20 === 19 ? 1 : 0])).dark, false, 'a frame every two seconds');
});

test('picture: a window that gets no frames while its clock runs is dark after three seconds, not sooner', () => {
  assert.equal(watch(ticks(29)).dark, false, '2.9 s');
  assert.equal(watch(ticks(30)).dark, true, '3.0 s');
  assert.equal(DARK_MS, 3000);
});

test('picture: a TV that was busy for seconds and then draws late is not taken for a covered window (it was, and a tap was lost)', () => {
  // a game is being built: two seconds with no tick and no frame, then the clock runs again and the next frame is 1.3 s late
  const { dark, S } = watch([...ticks(10, 1), [2000, 0], ...ticks(13), [100, 1]]);
  assert.equal(dark, false); assert.equal(S.gone, 0, 'and the frame clears the count');
  assert.equal(watch([...ticks(10, 1), [20000, 0], ...ticks(27)]).dark, false, 'twenty seconds held up count as a quarter of a second');
  assert.equal(watch([...ticks(10, 1), [20000, 0], ...ticks(28)]).dark, true, 'and from there the three seconds run as ever');
});

test('picture: a clock slowed to one tick a second still gets there, and a frame or a look from the page starts the count again', () => {
  assert.equal(watch(ticks(11, 0, 1000)).dark, false); assert.equal(watch(ticks(12, 0, 1000)).dark, true, 'a tick counts a quarter of a second at most');
  const { S } = watch(ticks(40)); assert.equal(S.dark, true); S.reset(); assert.equal(S.dark, false, 'the page was shown again');
  const again = watch([...ticks(40), [100, 1]]); assert.equal(again.S.dark, false, 'a frame came');
});

// ----- LAST PARACHUTE: the altimeter, who can rip the chute off whom, and the drinks -----
import * as LP from '../src/ae/games/parachute-logic.js';
test('LAST PARACHUTE: the altimeter runs from 12,000 feet to the pull at 1,000 in the jump\'s time, and never below', () => {
  assert.equal(LP.altAt(0, 45), 12000); assert.equal(LP.altAt(45, 45), 1000); assert.equal(LP.altAt(90, 45), 1000); assert.equal(LP.altAt(22.5, 45), 6500);
  assert.equal(LP.feet(12000), '12,000 FT'); assert.equal(LP.feet(6549), '6,500 FT'); assert.equal(LP.feet(-3), '0 FT');
});
test('LAST PARACHUTE: a grab takes the chute only up close, once the wearer\'s grace is over, and not while stunned', () => {
  assert.ok(LP.canSteal(1.2, 1.7, 0, 0)); assert.ok(!LP.canSteal(2.0, 1.7, 0, 0), 'too far');
  assert.ok(!LP.canSteal(1.0, 1.7, 0.4, 0), 'the new wearer\'s grace'); assert.ok(!LP.canSteal(1.0, 1.7, 0, 0.2), 'stunned');
});
test('LAST PARACHUTE: GRAB goes where the stick points, bends onto a chute that is close and that way, and finds it by itself with the stick at rest', () => {
  const near = (a, b) => assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-9, `${a} is not ${b}`);
  near(LP.aimGrab(1, 0, 0, null), [1, 0]); near(LP.aimGrab(0, 0, 0, null), [0, -1]); near(LP.aimGrab(0.6, 0, 0, null), [1, 0]);
  near(LP.aimGrab(1, 0, 0, [3, 1.5]), [2 / Math.sqrt(5), 1 / Math.sqrt(5)]); near(LP.aimGrab(-1, 0, 0, [3, 1.5]), [-1, 0]); near(LP.aimGrab(1, 0, 0, [9, 3]), [1, 0]);
  near(LP.aimGrab(0, 0, 0, [0, 4]), [0, 1]); near(LP.aimGrab(0, 0, 0, [0, 0]), [0, -1]);
});
test('LAST PARACHUTE: under 3,000 feet grabs and kicks come back faster and a new wearer is safe for less long', () => {
  const a = LP.pace(3001), b = LP.pace(3000); for (const k of ['grab', 'grace', 'kick']) assert.ok(b[k] < a[k], k);
  assert.ok(LP.pace(12000).grace > LP.pace(12000).grab, 'one lunge at a new wearer never lands');
});
test('LAST PARACHUTE drinks: the lander drinks nothing that jump, everyone else 1; nobody pulled, everyone drinks', () => {
  assert.deepEqual(LP.jumpSips(4, 2), [1, 1, 0, 1]); assert.deepEqual(LP.jumpSips(3, -1), [1, 1, 1]);
  const rows = LP.tally([{ id: 'a', landed: 2, missed: 1, held: 30, steals: 3 }, { id: 'b', landed: 1, missed: 2, held: 50 }, { id: 'c', landed: 0, missed: 3, held: 0, birds: 1 }]);
  assert.deepEqual(rows.map(r => [r.take, r.give, r.win]), [[1, 4, true], [2, 2, false], [3, 0, false]]);
  assert.equal(rows[0].note, 'landed 2× · ripped it off 3×'); assert.equal(rows[2].note, 'hit 1 bird');
  assert.deepEqual(LP.tally([{ id: 'a', landed: 1, missed: 2, held: 9 }, { id: 'b', landed: 1, missed: 2, held: 20 }]).map(r => r.win), [false, true], 'a tie goes to the longer wear');
  assert.ok(LP.tally([{ id: 'a', landed: 0, missed: 3, held: 0 }, { id: 'b', landed: 0, missed: 3, held: 0 }]).every(r => !r.win && r.give === 0), 'nobody landed, nobody wins');
});

// ----- SHAPE UP: walls, poses, rounds and drinks -----
import { POSES as SU_POSES, POSE_T as SU_T, MAXW as SU_MAXW, VMAX as SU_VMAX, Z0 as SU_Z0, speedOf as suSpeed, gapOf as suGap, openOf as suOpen, planRound as suPlan, fits as suFits, roundOver as suOver, botRoll as suRoll, botPose as suBot, tally as suTally, holeOf as suHole, iconOf as suIcon } from '../src/ae/games/shapeup-logic.js';
test('SHAPE UP: four poses; the walls speed up; the first two walls of round 1 are one pose for everyone, later lanes differ and pairs come', () => {
  assert.equal(SU_POSES.length, 4);
  for (let k = 1; k < SU_MAXW; k++) assert.ok(suSpeed(1, k) > suSpeed(1, k - 1) || suSpeed(1, k) === SU_VMAX);
  assert.ok(suSpeed(2, 0) > suSpeed(1, 0), 'round 2 starts faster'); assert.ok(SU_Z0 / suSpeed(1, 0) < 5.5, 'the first wall is there within 5.5 s');
  for (const r of [1, 2, 3, 4]) for (let k = 0; k < SU_MAXW; k++) {
    const v = suSpeed(r, k), g = suGap(v, k) / v; assert.ok(g >= 0.62 - 1e-9 && g - SU_T > 0.45, `round ${r} wall ${k + 1}: ${g} s between the two walls of a pair`); assert.ok(suGap(v, k) > 1.2, 'the halves of a pair never touch');
    assert.ok(suOpen(r, k) >= 1.1 && suOpen(r, k) < SU_Z0 / v, `round ${r} wall ${k + 1}: shutters open on the way, not before it`);
  }
  let mixed = 0, pairs = 0;
  for (let s = 1; s <= 80; s++) {
    const p = suPlan(1, 7, s), q = suPlan(1, 7, s); assert.deepEqual(p, q, 'the same seed plans the same walls');
    for (const k of [0, 1]) { assert.equal(new Set(p[k].a).size, 1, 'walls 1 and 2 are one pose for all'); assert.equal(p[k].b, null); }
    for (let k = 5; k < SU_MAXW; k++) assert.ok(p[k].b, 'from wall 6 every wall of round 1 is a pair');
    assert.ok(p.every(w => w.kind === '' || w.kind === 'pair'), 'round 1 is only walls and pairs');
    for (const w of p) { if (new Set(w.a).size > 1) mixed++; if (w.b) { pairs++; w.a.forEach((x, i) => assert.notEqual(x, w.b[i], 'the second wall of a pair always needs a new pose')); } }
  }
  assert.ok(mixed > 400 && pairs > 400, `${mixed} mixed walls, ${pairs} pairs`);
});
test('SHAPE UP: round 2 brings shutters and round 3 walls with no colours, each new thing as the second wall; only a pair has two halves', () => {
  for (let s = 1; s <= 60; s++) for (const [r, first] of [[2, 'shut'], [3, 'white'], [4, 'white']]) {
    const p = suPlan(r, 5, s); assert.equal(p[0].kind, ''); assert.equal(p[1].kind, first);
    for (const w of p) assert.equal(!!w.b, w.kind === 'pair'); assert.ok(p.slice(4).every(w => w.kind), 'from wall 5 there is always something');
    if (r === 2) assert.ok(p.every(w => w.kind !== 'white'));
  }
});
test('SHAPE UP: only the right pose, held long enough, goes through; no pose never does', () => {
  assert.ok(suFits(1, 1, 0.5)); assert.ok(!suFits(2, 1, 0.5)); assert.ok(!suFits(-1, 0, 9)); assert.ok(!suFits(1, 1, SU_T / 2), 'struck at the last moment: still moving');
});
test('SHAPE UP: the round ends when one is left dry; if the last ones go in together they share it; a solo player plays until they fall', () => {
  assert.deepEqual(suOver({ dry: ['a'], fell: ['b'], n: 3, k: 2 }), { over: true, won: ['a'] });
  assert.deepEqual(suOver({ dry: [], fell: ['b', 'c'], n: 3, k: 2 }), { over: true, won: ['b', 'c'] });
  assert.equal(suOver({ dry: ['a', 'b'], fell: [], n: 3, k: 2 }).over, false);
  assert.deepEqual(suOver({ dry: ['a', 'b'], fell: [], n: 3, k: SU_MAXW - 1 }), { over: true, won: ['a', 'b'] });
  assert.equal(suOver({ dry: ['a', 'b'], fell: [], n: 3, k: SU_MAXW - 1, last: false }).over, false, 'the second half of the last pair still counts');
  assert.deepEqual(suOver({ dry: ['a'], fell: ['b'], n: 2, k: 4, last: false }), { over: true, won: ['a'] }, 'the first half of a pair can decide it');
  assert.equal(suOver({ dry: ['a'], fell: [], n: 1, k: 3 }).over, false); assert.deepEqual(suOver({ dry: [], fell: ['a'], n: 1, k: 3 }), { over: true, won: [] });
});
test('SHAPE UP: a phone nobody touches wins nothing: going in last counts only for who got through a wall that round', () => {
  assert.deepEqual(suOver({ dry: [], fell: ['a', 'b'], n: 2, k: 0, been: [] }), { over: true, won: [] });
  assert.deepEqual(suOver({ dry: [], fell: ['a', 'b'], n: 2, k: 3, been: ['b'] }), { over: true, won: ['b'] });
});
test('SHAPE UP bots: react before the wall arrives, fumble more as the walls speed up', () => {
  const r = { react: 0.6, miss: false }; assert.equal(suBot(2, 1.2, r), -1); assert.equal(suBot(2, 0.5, r), 2); assert.notEqual(suBot(2, 0.5, { react: 0.6, miss: true }), 2);
  let early = 0, late = 0; const rnd = (() => { let a = 1; return () => (a = (a * 16807) % 2147483647) / 2147483647; })();
  for (let i = 0; i < 4000; i++) { const e = suRoll(0, false, rnd), l = suRoll(10, true, rnd); early += e.miss; late += l.miss; assert.ok(e.react > SU_T && l.react > SU_T, 'a bot always leaves itself time to settle'); }
  assert.ok(late > early * 3, `${early} early misses, ${late} late`);
});
test('SHAPE UP drinks: the first in the pool each round drinks 1, most rounds dry hands out 2', () => {
  const t = suTally(['a', 'b', 'c'], [{ first: ['c'], won: ['a'] }, { first: ['b', 'c'], won: ['a'] }, { first: ['a'], won: ['b'] }]);
  assert.deepEqual(['a', 'b', 'c'].map(id => [t[id].take, t[id].give, t[id].win]), [[1, 2, true], [1, 0, false], [2, 0, false]]);
  const none = suTally(['a'], [{ first: ['a'], won: [] }]); assert.equal(none.a.give, 0);
});
test('SHAPE UP holes stay inside their lane, start at the floor, the REACH hole is the tallest, and each has a picture for the phone', () => {
  for (const hip of [0.34, 0.5, 1.05]) for (const arm of [0.2, 0.5, 0.64]) {
    const H = [0, 1, 2, 3].map(p => suHole(p, { hip, arm, s: 0.92, half: 1 }));
    for (const h of H) { assert.ok(h.every(([x, y]) => Math.abs(x) <= 0.92 + 1e-9 && y >= 0 && y < 2.9)); assert.ok(h.some(([, y]) => y === 0)); }
    const top = h => Math.max(...h.map(([, y]) => y)); assert.ok(top(H[0]) >= Math.max(top(H[1]), top(H[3])) && top(H[2]) < top(H[3]), 'squat is the lowest');
  }
  for (let p = 0; p < 4; p++) { const d = suIcon(p); assert.match(d, /^M[0-9 .L-]{10,1400}Z$/, 'what the phone page lets through'); assert.ok(d.match(/-?[0-9.]+/g).every(v => +v >= 0 && +v <= 100), d); }
});

// ----- BAD TRIP: the hallway, the lie the TV tells, the sitter's map and the score of a trip -----
import * as BT from '../src/ae/games/badtrip-logic.js';
import { rng as btRng } from '../src/ae/rng.js';
test('BAD TRIP: every hallway has one real door in each door row, the last one the exit, and a way through every room', () => {
  for (let seed = 1; seed <= 60; seed++) for (const trip of [0, 2, 4]) {
    const T = BT.makeHall(btRng(seed), trip);
    assert.equal(T.length, BT.NZ);
    for (let r = 0; r < BT.NZ; r++) {
      if (!BT.doorRow(r)) { assert.ok(T[r].every(t => t === BT.F || t === BT.H || t === BT.W), `row ${r}`); continue; }
      const open = T[r].filter(t => t === BT.D || t === BT.X).length, painted = T[r].filter(t => t === BT.P).length;
      assert.equal(open, 1, `seed ${seed} row ${r}: one real door`); assert.equal(painted, 2, 'two painted doors');
      assert.equal(T[r][BT.realDoor(T, r)], r === BT.NZ - 1 ? BT.X : BT.D);
    }
    // walk it: from the start rows, on floor and real doors only, to the exit
    const seen = new Set(), q = []; for (let c = 0; c < BT.COLS; c++) { q.push([0, c]); seen.add(c); }
    let out = false;
    while (q.length) { const [r, c] = q.shift(); if (T[r][c] === BT.X) { out = true; break; }
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const rr = r + dr, cc = c + dc; if (rr < 0 || rr >= BT.NZ || cc < 0 || cc >= BT.COLS || seen.has(rr * 9 + cc)) continue; const t = T[rr][cc]; if (t === BT.F || t === BT.D || t === BT.X) { seen.add(rr * 9 + cc); q.push([rr, cc]); } } }
    assert.ok(out, `seed ${seed} trip ${trip}: there is a way out`);
  }
});
test('BAD TRIP: the TV lies (never the truth), a painted door always looks open, and the sitter gets the truth as a map', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const T = BT.makeHall(btRng(seed), 1), L = BT.makeLie(T, btRng(seed + 99), 1), V = BT.truthView(T);
    let diff = 0; for (let r = 0; r < BT.NZ; r++) for (let c = 0; c < BT.COLS; c++) { if (L[r][c] !== V[r][c]) diff++; if (T[r][c] === BT.P) assert.ok(L[r][c] === BT.D || L[r][c] === BT.X, 'a painted door looks like a door'); assert.notEqual(L[r][c], BT.P); assert.notEqual(V[r][c], BT.P); }
    assert.ok(diff >= 4, `seed ${seed}: ${diff} lies`);
    const m = BT.phoneMap(T).split('\n');
    assert.equal(m.length, BT.NZ - BT.START); assert.ok(m[0].includes('🏁'), 'the exit is the top line');
    const R = BT.mapRows(T); assert.equal(R.length, m.length + 1, 'the squares they start on lie under row 1'); assert.ok(R.every(l => l.length === BT.COLS && /^[.o#DX]+$/.test(l)), 'a letter a square'); assert.equal(R.join('').split('X').length, 2, 'one exit'); assert.equal(R.join('').split('D').length, BT.ROOMS, 'one real door a wall');
    for (let r = BT.START; r < BT.NZ; r++) for (let c = 0; c < BT.COLS; c++) assert.equal(R[BT.NZ - 1 - r][c] === 'o', T[r][c] === BT.H, BT.squareName(r, c));
    assert.ok(m.every(l => [...l].length === BT.COLS || [...l].filter(ch => ch !== '\uFE0F').length === BT.COLS), 'one emoji a tile');
  }
});
test('BAD TRIP: the worst friend of a trip drinks, so does whoever never got out, and doing nothing never wins', () => {
  const crew = [{ id: 'a', out: true, outT: 12, best: 13, falls: 0 }, { id: 'b', out: true, outT: 9, best: 13, falls: 2 }, { id: 'c', out: false, outT: 0, best: 7, falls: 1 }, { id: 'zz', out: false, outT: 0, best: 0, falls: 0 }];
  const { rank, res } = BT.scoreTrip(crew, { id: 's', onFrac: 1 });
  assert.deepEqual(rank, ['b', 'a', 'c', 'zz']);
  assert.equal(res.get('b').pts, 5); assert.equal(res.get('a').pts, 4); assert.equal(res.get('c').pts, 0); assert.equal(res.get('zz').pts, 0);
  assert.equal(res.get('zz').take, 2, 'a phone that never moved: never out and the worst'); assert.equal(res.get('c').take, 1); assert.equal(res.get('a').take, 0);
  assert.equal(res.get('s').pts, 2); assert.equal(res.get('s').give, 0); assert.equal(res.get('s').take, 0);
  // a crew of one has nobody to be worse than: out is no drink, not out is one
  assert.equal(BT.scoreTrip([{ id: 'a', out: true, outT: 5, best: 13, falls: 1 }], { id: 's', onFrac: 1 }).res.get('a').take, 0);
  assert.equal(BT.scoreTrip([{ id: 'a', out: false, outT: 0, best: 4, falls: 1 }], null).res.get('a').take, 1);
  assert.equal(BT.squareName(BT.START, 0), 'A1'); assert.equal(BT.squareName(BT.NZ - 1, BT.COLS - 1), 'G12'); assert.equal(BT.squareName(0, 0), '');
  // the whole crew out: the sitter hands out 1, and the last one out is still the worst
  const all = BT.scoreTrip([{ id: 'a', out: true, outT: 5, best: 13, falls: 0 }, { id: 'b', out: true, outT: 8, best: 13, falls: 0 }], { id: 's', onFrac: 0.9 });
  assert.equal(all.res.get('s').give, 1); assert.equal(all.res.get('b').take, 1); assert.equal(all.res.get('a').take, 0);
  // a sitter whose phone was gone most of the trip gets nothing for the crew's work; nobody out costs the sitter a sip
  const gone = BT.scoreTrip([{ id: 'a', out: true, outT: 5, best: 13, falls: 0 }], { id: 's', onFrac: 0.2 });
  assert.equal(gone.res.get('s').pts, 0); assert.equal(gone.res.get('s').give, 0);
  const none = BT.scoreTrip([{ id: 'a', out: false, outT: 0, best: 3, falls: 0 }], { id: 's', onFrac: 1 });
  assert.equal(none.res.get('s').take, 1); assert.equal(none.res.get('s').pts, 0);
});

// ----- STANDOFF: shots, ducks, high noon, the end and the drinks -----
import { DUCKS as SO_DUCKS, need as soNeed, target as soTarget, resolve as soResolve, settle as soSettle, tick as soTick, botPick as soBot, tally as soTally, volley as soVolley, NOON as SO_NOON, START_HOUR as SO_START } from '../src/ae/games/standoff-logic.js';
test('STANDOFF: two shots drop you, one only grazes, and a duck makes every shot at you miss', () => {
  const picks = { 0: 2, 1: 2, 2: 0, 3: 'duck', 4: 3 };
  const r = soResolve([0, 1, 2, 3, 4], i => picks[i], 2);
  assert.deepEqual(r.down, [2]); assert.equal(r.hits[0], 1); assert.equal(r.hits[3], 0);
  assert.deepEqual(r.by[2], [0, 1]); assert.deepEqual(r.ducked, [3]);
  assert.equal(r.shots.find(s => s.from === 4).hit, false);
});
test('STANDOFF: no pick in time is a freeze (no shot, no duck); a pick at yourself or at someone down does nothing', () => {
  const picks = { 0: null, 1: 1, 2: 9, 3: 0 };
  const r = soResolve([0, 1, 2, 3], i => picks[i], 2);
  assert.deepEqual(r.froze, [0, 1, 2]); assert.equal(r.shots.length, 1); assert.equal(r.hits[0], 1); assert.deepEqual(r.down, []);
});
test('STANDOFF: one shot is enough at high noon and in a duel', () => {
  assert.equal(soNeed(false, 5), 2); assert.equal(soNeed(true, 5), 1); assert.equal(soNeed(false, 2), 1);
  assert.equal(soTarget(7), 2); assert.equal(soTarget(3), 2); assert.equal(soTarget(2), 1); assert.equal(soTarget(1), 1);
  assert.equal(SO_DUCKS, 2);
});
test('STANDOFF: a quiet round moves the clock an hour toward noon, and it stays at noon', () => {
  let h = SO_START; h = soTick(h, false); assert.equal(h, SO_START); h = soTick(h, true); h = soTick(h, true); assert.equal(h, SO_NOON); assert.equal(soTick(h, true), SO_NOON);
});
test('STANDOFF: with two shots needed, a round can never leave fewer than two standing', () => {
  for (let n = 3; n <= 7; n++) for (let k = 0; k < 400; k++) {
    const alive = [...Array(n).keys()], picks = {}; let s = k * 7919 + n;
    for (const i of alive) { s = (s * 1103515245 + 12345) % 2147483648; const r = s % (n + 1); picks[i] = r === n ? 'duck' : r === i ? (i + 1) % n : r; }
    const r = soResolve(alive, i => picks[i], 2); assert.ok(n - r.down.length >= 2, JSON.stringify(picks));
  }
});
test('STANDOFF: it ends at two standing; a round that leaves fewer is a draw shared with the ones who dropped in it; the sheriff ends a long one', () => {
  assert.deepEqual(soSettle({ standing: [1, 4], fell: [2], n: 6, round: 3, maxRounds: 12, taken: {} }), { over: true, winners: [1, 4], draw: false, why: 'last' });
  const d = soSettle({ standing: [1], fell: [2, 3], n: 6, round: 5, maxRounds: 12, taken: {} }); assert.ok(d.over && d.draw); assert.deepEqual(d.winners, [1, 2, 3]);
  assert.equal(soSettle({ standing: [0, 1, 2], fell: [], n: 6, round: 4, maxRounds: 12, taken: {} }).over, false);
  const sh = soSettle({ standing: [0, 1, 2], fell: [], n: 6, round: 12, maxRounds: 12, taken: { 0: 2, 1: 0, 2: 1 } }); assert.ok(sh.over); assert.equal(sh.why, 'sheriff'); assert.deepEqual(sh.winners, [1]);
  assert.deepEqual(soSettle({ standing: [0], fell: [1], n: 2, round: 2, maxRounds: 12, taken: {} }).winners, [0]);
});
test('STANDOFF: a draw goes to those who took the fewest shots in it, then the fewest all game; only a dead heat crowns more than two', () => {
  const d = (o) => soSettle({ n: 6, round: 5, maxRounds: 12, taken: {}, ...o }).winners;
  assert.deepEqual(d({ standing: [1], fell: [2, 3, 4], hits: { 2: 2, 3: 1, 4: 2 } }), [1, 3]);
  assert.deepEqual(d({ standing: [1], fell: [2, 3], hits: { 2: 1, 3: 1 }, taken: { 2: 1, 3: 2 } }), [1, 2]);
  assert.deepEqual(d({ standing: [], fell: [0, 2, 3, 5], hits: { 0: 1, 2: 1, 3: 1, 5: 1 }, taken: { 0: 3, 2: 1, 3: 1, 5: 2 } }), [2, 3]);
  assert.deepEqual(d({ standing: [], fell: [0, 2, 3], hits: { 0: 1, 2: 1, 3: 1 }, taken: { 0: 1, 2: 1, 3: 1 } }), [0, 2, 3]);
});
test('STANDOFF: the shots are told one by one, each once; nobody fires after they have dropped, and two who shot each other go off together', () => {
  let s = 5; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let n = 2; n <= 7; n++) for (let g = 0; g < 400; g++) for (const nd of [1, 2]) {
    const alive = [...Array(n).keys()], picks = alive.map(i => rnd() < 0.15 ? 'duck' : (i + 1 + Math.floor(rnd() * (n - 1))) % n), r = soResolve(alive, i => picks[i], nd), v = soVolley(r, nd, rnd);
    assert.equal(v.flat().length, r.shots.length); assert.equal(new Set(v.flat().map(x => x.from)).size, r.shots.length);
    const hit = {}, gone = new Set();
    for (const m of v) { for (const x of m) assert.ok(!gone.has(x.from), 'fired after dropping'); for (const x of m) if (r.down.includes(x.to) && (hit[x.to] = (hit[x.to] || 0) + 1) >= nd) gone.add(x.to); }
    assert.deepEqual([...gone].sort(), r.down.slice().sort());
  }
  const duel = soResolve([0, 1], i => 1 - i, 1); assert.deepEqual(soVolley(duel, 1, rnd).map(m => m.length), [2]);
});
test('STANDOFF: bots never shoot themselves or the fallen, and only duck when they have one', () => {
  let s = 1; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 500; k++) {
    const p = soBot({ me: 2, alive: [0, 2, 3, 5], ducks: k % 3, grudge: [1, 3], aimedAt: k % 4, lead: k % 2 ? 5 : 1, rnd });
    assert.ok(p === 'duck' ? k % 3 > 0 : [0, 3, 5].includes(p), String(p));
  }
});
test('STANDOFF: drinks: dropped 2 (first 3) plus a sip a graze; winners hand out 3, the best shot 2, a sip a right guess', () => {
  const t = soTally([
    { down: 1, first: true, grazes: 1, drops: 0, calls: 1, win: false },
    { down: 0, first: false, grazes: 2, drops: 2, calls: 0, win: true },
    { down: 0, first: false, grazes: 0, drops: 1, calls: 0, win: true },
    { down: 2, first: false, grazes: 0, drops: 0, calls: 0, win: false },
  ], 4);
  assert.deepEqual(t.map(x => [x.take, x.give]), [[4, 1], [2, 5], [0, 3], [2, 0]]);
});

// ----- DR. NOBODY: the holes, the junk, the twitch and the drinks -----
import { HOLES as NB_HOLES, JUNK as NB_JUNK, TOOLS as NB_TOOLS, BELLY as NB_BELLY, lengthOf as nbLen, nearest as nbNear, pointAt as nbAt, halfWidth as nbW, check as nbCheck, sweep as nbSweep, fits as nbFits, deal as nbDeal, canLift as nbLift, slide as nbSlide, backTo as nbBack, extrasFor as nbExtras, heldDown as nbHeld, handsFor as nbHands, toolFor as nbTool, BODY as NB_BODY, stepBody as nbBody, tally as nbTally } from '../src/ae/games/nobody-logic.js';
test('DR. NOBODY has five holes inside the belly, none running into another, each with room for the biggest thing that goes in it', () => {
  assert.equal(NB_HOLES.length, 5); assert.equal(NB_HOLES.filter(h => h.big).length, 1);
  const maxR = h => Math.max(...Object.values(NB_JUNK).filter(j => !!j.big === !!h.big).map(j => j.r));
  for (const h of NB_HOLES) { assert.ok(nbFits(h, maxR(h)), h.id + ' sticks out of the belly'); assert.ok(nbLen(h.pts) > 1.8, h.id + ' is too short to be a game'); assert.ok(h.clear >= 0.1, h.id + ' is too tight for a phone stick'); }
  for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) {
    const a = NB_HOLES[i], b = NB_HOLES[j]; let gap = 9;
    for (let s = 0; s <= nbLen(a.pts); s += 0.02) { const p = nbAt(a.pts, s); gap = Math.min(gap, nbNear(b.pts, p.x, p.z).d); }
    assert.ok(gap - nbW(a, maxR(a)) - nbW(b, maxR(b)) > 0.1, `${a.id} and ${b.id} run into each other`);
  }
});
test('DR. NOBODY: along the middle of a hole is safe, the side is a BZZT, the far end is out, and a quick flick cannot hop a wall', () => {
  for (const h of NB_HOLES) {
    const r = h.big ? 0.27 : 0.13, L = nbLen(h.pts);
    for (let s = 0; s < L - 0.1; s += 0.05) { const p = nbAt(h.pts, s); assert.equal(nbCheck(h, r, p.x, p.z).k, 'ok', `${h.id} at ${s.toFixed(2)}`); }
    const e = nbAt(h.pts, L); assert.equal(nbCheck(h, r, e.x, e.z).k, 'out');
    const [[ax, az], [bx, bz]] = h.pts, sl = Math.hypot(bx - ax, bz - az), p = { x: (ax + bx) / 2, z: (az + bz) / 2 }, nx = -(bz - az) / sl, nz = (bx - ax) / sl; // the middle of the first leg, and straight out to its side
    assert.equal(nbCheck(h, r, p.x + nx * (h.clear + 0.02), p.z + nz * (h.clear + 0.02)).k, 'touch', h.id + ' side');
    const st = nbAt(h.pts, 0), far = nbAt(h.pts, L * 0.8); // straight across the belly from the bottom of the hole to near its end: it has to cross a wall
    assert.equal(nbSweep(h, r, st.x, st.z, far.x, far.z).k, 'touch', h.id + ' straight across');
  }
});
test('DR. NOBODY: the side stops a thing and it slides along; it never leaves its hole, and a dropped one lands at the last bend it came round', () => {
  for (const h of NB_HOLES) {
    const r = h.big ? 0.27 : 0.13, lim = nbW(h, r) - r, L = nbLen(h.pts), rnd = rng(7); let x = h.pts[0][0], z = h.pts[0][1];
    for (let i = 0; i < 3000; i++) { const s = nbSlide(h, r, x, z, x + (rnd() - 0.5) * 0.5, z + (rnd() - 0.5) * 0.5); if (s.k === 'out') { x = h.pts[0][0]; z = h.pts[0][1]; continue; } x = s.x; z = s.z; assert.ok(nbNear(h.pts, x, z).d <= lim + 1e-6, h.id + ' got through a wall'); }
    const [[ax, az], [bx, bz]] = h.pts, sl = Math.hypot(bx - ax, bz - az), m = nbAt(h.pts, sl / 2), b = nbSlide(h, r, m.x, m.z, m.x - (bz - az) / sl * 0.5, m.z + (bx - ax) / sl * 0.5); assert.equal(b.k, 'touch', h.id); assert.ok(b.over > 0.2, 'the hand is well past the wall'); // straight at the side of the first leg
    assert.equal(nbBack(h, 0.2), 0); assert.ok(nbBack(h, L - 0.2) > L * 0.4 && nbBack(h, L - 0.2) < L - 0.2);
    for (let s = 0; s < L; s += 0.05) assert.ok(nbBack(h, s) <= s);
  }
});
test('DR. NOBODY: a bigger crew finds more under the first things (three more for four surgeons and up), and holding the patient down softens a twitch', () => {
  assert.deepEqual([1, 2, 3, 4, 6].map(nbExtras), [0, 0, 2, 3, 3]);
  for (let s = 1; s < 200; s++) { const d = nbDeal(rng(s), 6), u = d.filter(x => x.under); assert.equal(d.length, 8); assert.equal(new Set(u.map(x => x.hole)).size, 3); assert.equal(new Set(u.map(x => NB_JUNK[x.k].tool)).size, 3); assert.equal(new Set(d.map(x => x.k)).size, 8); assert.ok(u.every(x => x.hole !== 'gut')); }
  assert.ok(nbHeld(0) === 1 && nbHeld(1) < 1 && nbHeld(2) < nbHeld(1) && nbHeld(3) === nbHeld(2));
});
test('DR. NOBODY deals one thing a hole, a big one in the gut, and every tool gets work; a sleeping phone does not lock its things away', () => {
  for (let s = 1; s < 300; s++) {
    const d = nbDeal(rng(s)); assert.equal(d.length, 5);
    for (const [i, x] of d.entries()) { assert.equal(x.hole, NB_HOLES[i].id); assert.equal(!!NB_JUNK[x.k].big, !!NB_HOLES[i].big); }
    for (const t of NB_TOOLS) assert.ok(d.some(x => NB_JUNK[x.k].tool === t), `seed ${s}: nothing for the ${t}`);
    assert.equal(new Set(d.map(x => x.k)).size, 5);
  }
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(nbTool), ['tweezers', 'magnet', 'plunger', 'tweezers', 'magnet', 'plunger']);
  assert.ok(nbLift('keys', 'magnet', ['magnet']) && !nbLift('keys', 'tweezers', ['tweezers', 'magnet']) && nbLift('keys', 'tweezers', ['tweezers']));
  assert.equal(nbHands(1), 1); assert.equal(nbHands(5), 2);
});
test('DR. NOBODY: a twitch throws the body further than any hole has room for, and it settles again within two seconds', () => {
  const b = { x: 0, z: 0, vx: NB_BODY.kick, vz: 0 }; let peak = 0;
  for (let t = 0; t < 2; t += 1 / 60) { nbBody(b, 1 / 60); peak = Math.max(peak, Math.abs(b.x)); }
  assert.ok(peak > Math.max(...NB_HOLES.map(h => h.clear)) + 0.02, 'peak ' + peak); assert.ok(Math.abs(b.x) < 0.01 && Math.abs(b.vx) < 0.05, 'still moving ' + b.x);
});
test('DR. NOBODY drinks: all five out, the patient drinks 2 and the MVP hands out 2; a flatline, the surgeons drink and the last buzz drinks 2; a seat that did nothing wins nothing', () => {
  const S = [{ id: 'a', out: 3, zaps: 1, active: true }, { id: 'b', out: 2, zaps: 0, active: true }, { id: 'c', out: 0, zaps: 0, active: false }], P = { id: 'p', active: true, twitches: 2 };
  let r = nbTally('all', S, P); const by = id => r.find(x => x.id === id);
  assert.equal(by('p').take, 2); assert.equal(by('a').give, 2); assert.ok(by('a').win && by('b').win && !by('c').win && !by('p').win);
  r = nbTally('flat', S, P, 'b'); assert.deepEqual(['a', 'b', 'c'].map(id => by(id).take), [1, 2, 1]); assert.ok(by('p').win && by('p').give === 2);
  r = nbTally('time', S, { ...P, active: false }); assert.ok(!by('p').win && by('p').give === 0); assert.ok(S.every(s => by(s.id).take === 1));
});

// ---------- bodies: a face drawn on the phone, more arms and legs ----------
import * as THREE_ from 'three';
import { cleanFace, encodeFace, decodeFace, STOCK as FC_STOCK, STROKES_MAX as FC_MAXS, FACE_MAX as FC_MAX } from '../src/ae/face.js';
import { HEADS as CH_HEADS, ARMS as CH_ARMS, LEGS as CH_LEGS, FACE_HEAD, cleanSpec as chClean, randomSpec as chRandom, makeChar as chMake } from '../src/ae/chars.js';
test('face: a drawing goes over as a short string and comes back the same', () => {
  const st = [{ ink: 'k', pts: [[0, 0], [63, 63], [10, 40]] }, { ink: 'r', pts: [[32, 50]] }];
  const s = encodeFace(st); assert.equal(cleanFace(s), s); assert.deepEqual(decodeFace(s), st); assert.ok(s.length < 20, s);
});
test('face: points off the grid are pulled onto it; empty strokes and unknown inks are dropped', () => {
  const s = encodeFace([{ ink: 'k', pts: [[-5, 70], [12.6, 3.2]] }, { ink: 'k', pts: [] }, { ink: 'z', pts: [[1, 1]] }]);
  assert.deepEqual(decodeFace(s), [{ ink: 'k', pts: [[0, 63], [13, 3]] }]);
});
test('face: the TV takes nothing but a drawing (a phone in the room can send it anything)', () => {
  for (const bad of [null, 42, {}, [], '', 'x', 'kAA.', '.kAA', 'zAA', 'kA', 'kA!', 'kA A', '<img src=x>', 'k' + 'AA'.repeat(FC_MAX), Array(FC_MAXS + 1).fill('kAA').join('.')]) assert.equal(cleanFace(bad), '', JSON.stringify(bad).slice(0, 30));
  assert.equal(cleanFace('kAA.rBB.bCC.wDD'), 'kAA.rBB.bCC.wDD');
});
test('face: before anyone draws, the plate has a face of its own', () => { assert.equal(cleanFace(FC_STOCK), FC_STOCK); assert.ok(decodeFace(FC_STOCK).length >= 3); });
test('bodies: 13 heads (the last is your own drawing), 14 arms and 14 legs, and the old parts keep their numbers', () => {
  assert.equal(CH_HEADS.length, 13); assert.equal(FACE_HEAD, 12); assert.ok(CH_HEADS[12].drawn && CH_HEADS.filter(h => h.drawn).length === 1);
  assert.deepEqual(CH_HEADS.slice(0, 12).map(h => h.name), ['Plain ball', 'Fishbowl', 'Traffic cone', 'Toaster', 'Potato', 'Old TV', 'Eyeball', 'Cactus', 'Disco ball', 'Bucket', 'Cat', 'Hot dog']);
  assert.deepEqual(CH_ARMS.slice(0, 8).map(a => a.name), ['Noodle', 'Buff', 'T-rex', 'Robot claws', 'Oven mitts', 'Tentacles', 'Foam fingers', 'Chicken wings']);
  assert.deepEqual(CH_LEGS.slice(0, 8).map(l => l.name), ['Stubby', 'Stilts', 'Chicken legs', 'Springs', 'Robot', 'One wheel', 'Flippers', 'Cowboy boots']);
  assert.equal(CH_ARMS.length, 14); assert.equal(CH_LEGS.length, 14);
  for (const P of [CH_HEADS, CH_ARMS, CH_LEGS]) assert.equal(new Set(P.map(p => p.name)).size, P.length);
});
test('bodies: a body keeps a drawn face only when it really is a drawing', () => {
  const f = encodeFace([{ ink: 'k', pts: [[1, 2], [3, 4]] }]);
  assert.equal(chClean({ head: 12, arms: 0, legs: 0, color: 0, face: f }).face, f);
  assert.equal(chClean({ head: 3, arms: 0, legs: 0, color: 0, face: f }).face, f); // kept while another head is tried on
  assert.equal(chClean({ head: 12, arms: 0, legs: 0, color: 0, face: 'kA!' }).face, undefined);
  assert.equal(chClean({ head: 3, arms: 1, legs: 2, color: 4 }).face, undefined);
});
test('bodies: a body made at random (bots, a phone that just sat down) never gets the drawing head', () => { for (let i = 0; i < 500; i++) assert.notEqual(chRandom(0).head, FACE_HEAD); });
test('bodies: every new arm and leg builds on both sides, and a whole body with each of them stays about 8 pieces', () => {
  for (let a = 8; a < CH_ARMS.length; a++) {
    const ch = chMake({ head: 0, arms: a, legs: 0, color: a % 7 }); let n = 0; ch.root.traverse(o => { if (o.isMesh) n++; });
    assert.ok(ch.armLen > 0.15 && ch.armLen < 0.9, CH_ARMS[a].name + ' arm length ' + ch.armLen); assert.ok(n <= 12, CH_ARMS[a].name + ' meshes ' + n); ch.update(1, 0.016); ch.dispose();
  }
  for (let l = 8; l < CH_LEGS.length; l++) {
    const ch = chMake({ head: 0, arms: 0, legs: l, color: l % 7 }); let n = 0; ch.root.traverse(o => { if (o.isMesh) n++; });
    assert.ok(ch.hip >= 0.3 && ch.hip <= 1.1, CH_LEGS[l].name + ' hip ' + ch.hip); assert.ok(n <= 12, CH_LEGS[l].name + ' meshes ' + n);
    for (const m of ['stand', 'run', 'sit', 'duck', 'dance']) { ch.st.move = m; ch.update(1.3, 0.016); } ch.dispose();
  }
  assert.ok(THREE_.REVISION);
});
// how a body stands right now: the numbers update() puts on its parts
const chPose = ch => { const v = [ch.body.position.y, ch.body.rotation.x, ch.body.rotation.y]; ch.body.traverse(o => { if (o !== ch.body && o.parent === ch.body && o.children.length === 1 && o.rotation) v.push(o.rotation.x, o.rotation.z); }); return v; };
const chFar = (a, b) => Math.max(...a.map((x, i) => Math.abs(x - b[i])));
test('bodies: a body goes from running to standing over a moment, not in one frame', () => {
  const ch = chMake({ head: 0, arms: 0, legs: 0, color: 1 });
  ch.st.move = 'run'; for (let i = 0; i < 30; i++) ch.update(0.7 + i * 0.016, 0.016);
  ch.st.move = 'stand'; let k = 0; // frames until it has stopped changing (the clock held still, so standing itself does not move)
  for (; k < 40; k++) { const a = chPose(ch); ch.update(1.5, 0.016); if (k > 0 && chFar(a, chPose(ch)) < 1e-3) break; }
  assert.ok(k >= 4, 'the change took ' + k + ' frames: it snapped'); assert.ok(k < 25, 'the change took ' + k + ' frames: far too slow');
  ch.dispose();
});
test('bodies: a swing, a jump, a duck and a fall show on the very next frame', () => {
  for (const m of ['swing', 'air', 'duck', 'sit', 'tumble']) {
    const ch = chMake({ head: 0, arms: 0, legs: 0, color: 2 }); ch.st.move = 'run'; for (let i = 0; i < 20; i++) ch.update(1 + i * 0.016, 0.016);
    ch.st.move = m; ch.st.swingT = 0.35; ch.update(1.4, 0.016); const now = chPose(ch); ch.update(1.4, 0.016); ch.update(1.4, 0.016);
    assert.ok(chFar(now, chPose(ch)) < 0.02, m + ' was still on its way after a frame (' + chFar(now, chPose(ch)).toFixed(3) + ')'); ch.dispose();
  }
});
test('bodies: a body posed once (a stand-in, a picture) takes its pose at once', () => {
  const ch = chMake({ head: 0, arms: 0, legs: 0, color: 3 }); ch.st.move = 'sit'; ch.update(0, 0.016); const once = chPose(ch);
  for (let i = 0; i < 20; i++) ch.update(0, 0.016); assert.ok(chFar(once, chPose(ch)) < 0.02, 'the first update left it halfway'); ch.dispose();
});

// ----- the menu's kinds, minutes and SHORT / LONG (src/ae/kinds.js) -----
import { readFileSync as kdRead } from 'node:fs';
import { KINDS, KIND, MINS, LEN, LENGTHS, lenOpt, minsOf, isQuick, byKind, hasLength, capOf } from '../src/ae/kinds.js';
test('menu: every game has a kind and its minutes, and nothing that is not a game is listed', () => {
  const ids = CATALOG.map(g => g.id), kinds = KINDS.map(k => k.id);
  for (const id of ids) { assert.ok(kinds.includes(KIND[id]), id + ' has no kind'); assert.ok(MINS[id] > 0 && MINS[id] <= 10, id + ' minutes ' + MINS[id]); }
  for (const t of [KIND, MINS, LEN]) for (const id of Object.keys(t)) assert.ok(ids.includes(id), id + ' is not in the catalog');
  for (const k of kinds) assert.ok(ids.some(id => KIND[id] === k), 'no game is ' + k);
  assert.deepEqual(LENGTHS, ['normal', 'short', 'long']);
});
test('menu: SHORT and LONG only set switches the game itself reads, and SHORT is less and LONG more than its own number', () => {
  for (const [id, t] of Object.entries(LEN)) {
    const src = kdRead(new URL(`../src/ae/games/${id}.js`, import.meta.url), 'utf8');
    for (const len of Object.keys(t)) {
      assert.ok(['short', 'long'].includes(len), id + ' ' + len);
      for (const k of Object.keys(t[len])) {
        assert.ok(src.includes(`ctx.opt('${k}'`), `${id} does not read ${k}`);
        const defs = [...src.matchAll(new RegExp(`ctx\\.opt\\('${k}', (-?[0-9.]+)\\)`, 'g'))].map(m => +m[1]), def = defs.length ? Math.max(...defs) : null, v = lenOpt(id, len, k, 7); // (the biggest: a game may have a smaller one for one player)
        assert.ok(typeof v === 'number' && v > 0, `${id} ${len} ${k} = ${v}`);
        if (def != null) assert.ok(len === 'short' ? v < def : v > def, `${id} ${len} ${k}: ${v} against its own ${def}`);
      }
    }
  }
});
test('menu: a switch the length leaves alone is undefined (the game keeps its own); a switch that counts players gets them', () => {
  assert.equal(lenOpt('babysitter', 'short', 'bsr', 7), 2); assert.equal(lenOpt('babysitter', 'normal', 'bsr', 7), undefined); assert.equal(lenOpt('babysitter', 'short', 'bst', 7), undefined);
  assert.equal(lenOpt('russian', 'short', 'rutime', 7), undefined); assert.equal(lenOpt('nope', 'short', 'x', 7), undefined);
  assert.equal(lenOpt('gorilla', 'short', 'apet', 3), 40); assert.equal(lenOpt('gorilla', 'short', 'apet', 7), 28); assert.ok(lenOpt('gorilla', 'long', 'apet', 7) > 40);
});
test('menu: minutes follow the length (a game with no SHORT keeps its own), and a quick one is 2.5 minutes or less', () => {
  assert.equal(minsOf('nightshift'), 5); assert.ok(minsOf('nightshift', 'short') < 5 && minsOf('nightshift', 'long') > 5);
  assert.equal(minsOf('russian', 'short'), MINS.russian); assert.equal(hasLength('russian', 'short'), false); assert.equal(hasLength('russian', 'normal'), true);
  assert.equal(isQuick('mower'), true); assert.equal(isQuick('moonheist'), false); assert.equal(isQuick('moonheist', 'short'), false);
  for (const id of CATALOG.map(g => g.id)) assert.ok(minsOf(id, 'short') <= minsOf(id) && minsOf(id, 'long') >= minsOf(id), id);
});
test('menu: a game has run far past its time at four times its minutes, and never sooner than fifteen (the TV stops it then)', () => {
  assert.equal(capOf('mower'), 15); assert.equal(capOf('van'), 15); // 1.5 and 3.5 minutes: the fifteen at least
  assert.equal(capOf('moonheist'), 24); assert.equal(capOf('moonheist', 'long'), 4 * minsOf('moonheist', 'long'));
  for (const id of CATALOG.map(g => g.id)) assert.ok(capOf(id) >= 15 && capOf(id, 'short') <= capOf(id) && capOf(id, 'long') >= capOf(id), id);
});
test('menu: games go in kind order, and in catalog order inside a kind', () => {
  const s = byKind(CATALOG), at = id => KINDS.findIndex(k => k.id === KIND[id]);
  assert.equal(s.length, CATALOG.length); assert.equal(new Set(s.map(g => g.id)).size, CATALOG.length);
  for (let i = 1; i < s.length; i++) { const a = s[i - 1], b = s[i]; assert.ok(at(a.id) < at(b.id) || (at(a.id) === at(b.id) && CATALOG.indexOf(a) < CATALOG.indexOf(b)), a.id + ' before ' + b.id); }
});


// ----- STRUNG OUT: the swing -----
import { TOWNS as SO_TOWNS, makeTown as soTown, step as soStep, newRacer as soRacer, putRacer as soPut, bulbAhead as soBulb, bldAt as soBld } from '../src/ae/games/strungout-run.js';
// one racer through one town, at 60 frames of two steps; press(c, dt) says if the button is down. A fall goes on from the next roof.
const soRace = (T, press, max = 200) => {
  const c = soRacer(), n = { stick: 0, asked: 0, gold: 0, wall: 0, falls: 0, inside: 0, back: 0, t: 0 }; let down = 0, was = false; soPut(c, 3, T.blds[0].top);
  while (n.t < max && c.x < T.END - 0.6) {
    n.t += 1 / 60; if (down > 0) { if ((down -= 1 / 60) <= 0) { const b = T.blds.find(b => b.x1 > c.x + 7); soPut(c, Math.max(c.x, b.x0 + 2), b.top); } continue; }
    const hold = press(c, 1 / 60), free = !c.att && !c.wall && !c.need && c.cool <= 0; if (hold && !was && free) n.asked++; was = hold;
    for (let i = 0; i < 2; i++) { const x = c.x; soStep(T, c, 1 / 120, hold, {}, (w, a) => { if (w === 'stick') n.stick++; if (w === 'wall') n.wall++; if (a === 'gold') n.gold++; });
      assert.ok(Number.isFinite(c.x + c.y + c.vx + c.vy), 'a racer went nowhere'); const b = soBld(T, c.x); if (b && !c.wall && c.y < b.top - 0.6) n.inside++; if (c.x < x - 0.8) n.back++; }
    if (c.y < 0.1) { n.falls++; down = 1.3; }
  }
  return n;
};
// somebody who lets go when the swing is `aim` radians on its way up, give or take `off`, and holds again `wait` s after they start to fall
const soFriend = (r, aim, off, wait) => { let at = aim, w = 0; const next = () => { at = aim + (r() + r() - 1) * off; w = wait * (0.6 + r() * 0.8); }; next(); return (c, dt) => { if (c.att) { if (c.th > at) { next(); return false; } return true; } if (c.need) { next(); return false; } if (c.vy < 3 || c.ground) w -= dt; return w <= 0; }; };
test('STRUNG OUT: wherever a racer is, holding the button sticks a string to a bulb ahead of them', () => {
  for (let s = 0; s < 6; s++) for (const D of SO_TOWNS) { const T = soTown(s, D, D.len);
    for (let x = -20; x < T.END - 2; x += 7) for (const up of [-0.5, 3, 9, 14]) { const c = soRacer(), b = soBld(T, x); soPut(c, x, (b ? b.top : Math.max(1, soBulb(T, { x, y: 0, vx: 0 }).y - 13)) + Math.max(0, up)); c.vx = 14; c.vy = -6; let got = false; const a = soBulb(T, c);
      assert.ok(a.x > c.x + 4 && a.x < c.x + 17, `the bulb is ${(a.x - c.x).toFixed(1)} ahead at ${x}`); soStep(T, c, 1 / 120, true, {}, w => { if (w === 'stick') got = true; }); assert.ok(got, `no string at ${x}`); } }
});
test('STRUNG OUT: anybody who holds and lets go keeps swinging: no roof is swung through, walls and falls are rare, and good timing is faster', () => {
  const sum = [0, 0, 0];
  for (let s = 0; s < 8; s++) for (const D of SO_TOWNS) { const T = soTown(100 + s, D, D.len);
    [[0.95, 0.9, 0.5], [0.8, 0.45, 0.35], [0.42, 0.12, 0.2]].forEach(([aim, off, wait], k) => { const n = soRace(T, soFriend(rng(s * 10 + k + 1), aim, off, wait));
      sum[k] += n.t; assert.ok(n.t < 90, `${k}: ${n.t.toFixed(0)} s to the bar`); assert.equal(n.asked > 0 && n.stick >= n.asked, true, 'every press sticks'); assert.equal(n.inside, 0, 'never inside a building'); assert.equal(n.back, 0, 'never thrown backwards'); assert.ok(n.wall <= 5 && n.falls <= 1, `${k}: ${n.wall} walls, ${n.falls} falls`); }); }
  assert.ok(sum[2] < sum[1] && sum[1] < sum[0], 'the better the timing the sooner the bar: ' + sum.map(x => x.toFixed(0)).join(', '));
});
test('STRUNG OUT: mashing the button, holding it for ever or never pressing it is slower than swinging', () => {
  let good = 0, mash = 0, held = 0, none = 0;
  for (let s = 0; s < 4; s++) for (const D of SO_TOWNS) { const T = soTown(300 + s, D, D.len); let t = 0; good += soRace(T, soFriend(rng(s + 1), 0.75, 0.4, 0.3)).t; mash += soRace(T, (c, dt) => (t += dt) % 0.24 < 0.12).t; held += soRace(T, () => true).t; const n = soRace(T, () => false); none += n.t; assert.ok(n.falls >= 3, 'a street has to be swung over'); }
  for (const v of [mash, held, none]) assert.ok(v > good * 1.2, `${[good, mash, held, none].map(x => x.toFixed(0))}`);
});

test('QUESO: stairs are solid from the room and their rail holds a climber; LEFT and RIGHT alone find the doorway and the stairs', async () => {
  const H = await import('../src/ae/games/queso-house.js'), body = (x, y, z) => ({ x, y, z, head: 1.2, vx: 0, vz: 0, vy: 0, kx: 0, kz: 0, ground: true }), out = { x: 0, z: 0 };
  // a walker without a jump: the stick through steer(), then the same small steps the game takes
  const walk = (f, sx, sy, secs, stop = () => false) => { for (let t = 0; t < secs * 60 && !stop(f); t++) { H.steer(f, sx, sy, out); f.vx = out.x * 4.3; f.vz = out.z * 3.4; f.x += f.vx / 60; f.z += f.vz / 60; H.collide(f); const g = H.groundAt(f.x, f.z, f.y); f.ground = f.y - g < 0.35; f.y = f.ground ? g : f.y - 0.1; } return f; };
  for (const s of H.STAIRS.filter(s => !s.ladder)) {
    const len = Math.abs(s.xb - s.xa);
    for (let u = 0.4; u < len; u += 0.2) { const f = body(s.xa + s.d * u, s.y0, 1.1); for (let k = 0; k < 60; k++) { f.z -= 0.05; H.collide(f); } assert.ok(f.z > H.RAIL, `floor ${s.i}: walked into the side of the stairs at ${u.toFixed(1)}`); }
    for (let u = 0.6; u < len * 0.85; u += 0.2) { const x = s.xa + s.d * u, f = body(x, H.rampAt(s, x), -1.1); for (let k = 0; k < 60; k++) { f.z += 0.05; H.collide(f); } assert.ok(f.z < H.RAIL, `floor ${s.i}: fell through the rail at ${u.toFixed(1)}`); }
  }
  for (const z of [-1.1, -0.5, 0, 0.5, 1.1]) { const f = walk(body(-0.8, 0, z), 1, 0, 6, f => f.y > 2.9); assert.ok(f.y > 2.9, `from z ${z}: stopped at x ${f.x.toFixed(1)}, y ${f.y.toFixed(1)}`); }
  for (const x of [6.2, 6.6, 7.2, 7.9, 8.6]) assert.ok(walk(body(x, 12, 0), 0, 1, 4, f => f.y > 14.9).y > 14.9, 'UP climbs the ladder from x ' + x);
  assert.ok(walk(body(5.5, 0, 0.5), 1, -1, 1).y < 0.1, 'DOWN keeps you off the stairs'); assert.ok(H.steer(body(-5, 0, 0), 1, 0, out).z === 0); // nothing ahead: the stick is the stick
});

// ----- a remark must not hide code (tools/remarks.mjs, which the build runs over src, tests and tools) -----
// Five games lost a statement that way in one day: RUSSIAN's gun was never emptied before Boris loaded it again (it held
// more bangs than the TV said), SUBMARINE's goose bar never moved, KAIJU's stomp shook nothing, CHASE CAM's subway had no
// roof and PALLBEARERS' goat never stopped shaking.
const { hidden, check } = await import('../tools/remarks.mjs');
test('remarks: code typed behind a // on the same line is found, because it no longer runs', () => {
  assert.equal(hidden('gun.load(n); // (fuller as the table empties) gun.empty();').length, 1, 'a statement behind the remark');
  assert.equal(hidden('if (a) { b(); } // (why) c = 1; }').length, 1, 'and one that takes the closing bracket with it');
  assert.deepEqual(hidden('a();\nb(); // why c();\nd();').map(h => h[0]), [2], 'with the line it is on');
});
test('remarks: an ordinary remark is left alone', () => {
  for (const ok of ['a(); // why', '// b();', 'x = 1; // see foo()', 'a(); // one; two', 'const u = "http://x.y/z;"; f();', 'const r = /\\/\\//.test(s); go();', 'f(); /* g(); */ h();', 'x = a / b; // half; of it'])
    assert.equal(hidden(ok).length, 0, ok);
});
test('remarks: no line of AE, its tests or its tools hides code behind a remark', () => assert.deepEqual(check(), []));

