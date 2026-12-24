// ---------- HIGHJACK: the parts of the movie that need no browser. The script, the questions, the review and the drinks ----------
// Kept apart from highjack.js so tests/logic.test.mjs can check them with plain node.

// the movie, in order. len: seconds at full length (the TV page scales them with ?hjlen=)
export const SCENES = [
  { id: 'drop', no: 1, name: 'THE DROP', tag: '30,000 FEET. NO REFUNDS.', obj: 'JUMP WHEN THE LIGHT IS GREEN', len: 12 },
  { id: 'fall', no: 2, name: 'FREEFALL', tag: 'THE TARGET IS THE BIG WHITE PLANE.', obj: 'LAND ON THE PLANE. PULL IN THE GREEN', len: 27 },
  { id: 'roof', no: 3, name: 'THE ROOF', tag: 'IT IS VERY WINDY UP HERE.', obj: 'CRAWL TO THE HATCH. PLANT THE BOMB', len: 34 },
  { id: 'hold', no: 4, name: 'CARGO HOLD', tag: 'UNINVITED GUESTS.', obj: 'PUNCH THE BAD GUYS', len: 36 },
  { id: 'bank', no: 5, name: 'HARD BANK', tag: 'PLEASE STOW YOUR PIANO.', obj: 'DODGE THE SLIDING CARGO', len: 26 },
  { id: 'door', no: 6, name: 'THE DOOR', tag: 'SOMEBODY SHOT THE DOOR.', obj: 'MASH HOLD ON. CRAWL AWAY FROM THE HOLE', len: 16 },
  { id: 'aisle', no: 7, name: 'THE AISLE', tag: 'CHICKEN OR FISH?', obj: 'SHOOT THE BAD GUYS', len: 42 },
  { id: 'boss', no: 8, name: 'THE GENERAL', tag: 'HE HAS THE PRESIDENT. AND A CIGAR.', obj: 'HIT THE GENERAL FROM BEHIND', len: 46 },
  { id: 'pull', no: 9, name: 'PULL UP', tag: 'NOBODY IS FLYING THE PLANE.', obj: 'STICK DOWN AND MASH HEAVE', len: 20 },
  { id: 'end', no: 10, name: 'MR. PRESIDENT', tag: 'SOMEHOW, A HAPPY ENDING.', obj: 'ASK THE PRESIDENT A QUESTION', len: 34 },
];
// what everyone reads as a scene with new buttons starts: the goal (also on the TV), then a line a control
export const BRIEF = {
  drop: ['Jump out when the light turns green.', 'JUMP: only on green. Too slow and you get kicked out.'],
  fall: ['Land on the big white plane, on the red X.', 'Stick: steer. Fly through cash, not geese\nPULL: open your parachute in the green'],
  roof: ['Crawl to the hatch and plant the bomb.', 'Stick right: crawl\nHOLD ON: hold it in a gust of wind\nPLANT: mash it at the hatch\nThen run back!'],
  hold: ['Punch all the bad guys.', 'Stick: move\nPUNCH: stand close and tap\nRed ring: a grenade. Move!'],
  bank: ['Do not get hit by the sliding cargo.', 'Stick: get out of its way\nJUMP: over low things'],
  door: ['Do not get pulled out of the hole.', 'HOLD ON: mash it\nStick: crawl away from the hole'],
  aisle: ['Shoot the bad guys. Shoot the food cart too.', 'Stick: aim\nSHOOT: tap it fast'],
  boss: ['Knock out the General. He blocks the front, so hit him from behind.', 'Stick: move\nPUNCH: tap it'],
  pull: ['The plane is falling. Everyone pull it up.', 'Stick: pull DOWN and hold\nHEAVE: mash it'],
};
export const sceneIndex = id => SCENES.findIndex(s => s.id === id);

// the skydive. a0: how high they start (heights are over the jet's roof), v: falling, chute: under a canopy, zone: where a pull is
// clean, auto: where it opens by itself. A shorter movie falls from lower down, and the scene always lasts long enough for the
// earliest pull there is (`early` over the zone) to float all the way to the jet: on SHORT it used to run out, and everybody missed.
export const fallPlan = (len = 1) => {
  const F = { a0: Math.max(112, Math.min(200, 150 * (1 + (len - 1) * 0.7))), v: 9.2, chute: 3.1, zone: [11, 34], early: 6, auto: 5 };
  F.secs = (F.a0 - F.zone[1] - F.early) / F.v + (F.zone[1] + F.early + 3) / F.chute + 1.5; return F;
};

// what the crew asks the President, and what he says back
export const ASKS = [
  { q: 'Can we keep the plane?', a: 'It is in a cornfield, son. Sure.' },
  { q: 'Do you know my uncle Gary?', a: 'Everybody knows Gary.' },
  { q: 'Can I get a selfie?', a: 'Only from my good side. Both sides are my good side.' },
  { q: 'What is the Wi-Fi password?', a: 'It is "password". Tell no one.' },
  { q: 'Is the moon real?', a: 'That is classified.' },
  { q: 'Do we get paid for this?', a: 'In exposure.' },
  { q: 'Can you cancel my parking tickets?', a: 'Done. All forty-one of them.' },
  { q: 'Who would win, you or a bear?', a: 'I have fought three bears. I won twice.' },
  { q: 'Can I be Vice President?', a: 'There is an opening. The last one fell out of the plane.' },
  { q: 'Can you make tomorrow a holiday?', a: 'Done. National Hangover Day.' },
  { q: 'What is really in Area 51?', a: 'My old car. Long story.' },
  { q: 'Do you have any snacks?', a: 'One airline pretzel. It is from 1997.' },
  { q: 'Can we do this again next week?', a: 'Every Tuesday, boys.' },
  { q: 'Can I drive the motorcade?', a: 'I have seen how you land planes.' },
  { q: 'Is it true you can swim in the Oval Office?', a: 'Only on Fridays.' },
  { q: 'Can I have your sunglasses?', a: 'No. They are bulletproof. And mine.' },
];
// what the President asks the crew: everyone votes for a crewmate, and the winner drinks
export const PREZ = [
  'Which one of you screamed the whole way down?',
  'Which one of you ate my sandwich?',
  'Who here is the worst driver?',
  'Who would sell me out for a hot dog?',
  'Which one of you smells like that?',
  'Who should never touch a parachute again?',
  'Who is paying for the plane?',
  'Who cried during the hard bank?',
  'Which one of you is single? Asking for my daughter.',
  'Who do I NOT trust with the launch codes?',
];

// three different questions for one phone, from the seat's own little shuffle
export function asksFor(rnd, k = 3) {
  const a = ASKS.map((_, i) => i);
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a.slice(0, k);
}
// the question he answers: the one picked most; a tie goes to whoever picked first
export function topAsk(picks) {
  const n = new Map(), first = new Map();
  picks.forEach((q, i) => { if (q == null || q < 0) return; n.set(q, (n.get(q) || 0) + 1); if (!first.has(q)) first.set(q, i); });
  let best = -1; for (const [q, k] of n) if (best < 0 || k > n.get(best) || (k === n.get(best) && first.get(q) < first.get(best))) best = q;
  return best;
}
// the crewmate the room voted for (ids). Everyone tied at the top is picked; nobody voted, nobody picked.
export function voted(votes) {
  const n = new Map(); for (const v of votes) if (v != null) n.set(v, (n.get(v) || 0) + 1);
  const top = Math.max(0, ...n.values()); return top ? [...n.keys()].filter(k => n.get(k) === top) : [];
}

// the box office the crew has to earn for a perfect review: it grows with the crew, since more hands earn more
// (and with the length of the movie: some scenes are shorter in a short one, others are not)
export const target = (n, len = 1) => (50 + 22 * Math.max(1, n)) * (0.65 + 0.35 * len);
// the review: box office (in millions) against the target. 60% or more is FRESH.
export function review(box, n, len = 1) {
  const pct = Math.max(8, Math.min(99, Math.round(12 + 88 * Math.max(0, box) / target(n, len))));
  const fresh = pct >= 60;
  const quote = pct >= 90 ? '"A MASTERPIECE OF STUPIDITY."' : pct >= 75 ? '"SOMEHOW, IT WORKED."' : pct >= 60 ? '"LOUD. DUMB. WE LOVED IT."' : pct >= 40 ? '"THE PLANE DESERVED BETTER."' : '"STRAIGHT TO VIDEO."';
  return { pct, fresh, quote };
}

// what each crew member is remembered for: their biggest moment, good or bad (short: it sits on the drinks card)
export function credit(s) {
  const pl = (k, one, many) => (k === 1 ? one : many.replace('N', k));
  const c = [
    [s.kos >= 4 ? s.kos * 2 : 0, `${s.kos} KOs`], [s.hits >= 4 ? s.hits * 2 : 0, `${s.hits} goons shot`],
    [s.bull ? 9 : 0, 'Bullseye'], [s.cash >= 3 ? 4 + s.cash : 0, `Caught $${s.cash}M`], [s.finish ? 7 : 0, 'Super kick'], [s.boss >= 6 ? 3 + s.boss / 10 : 0, `Hit him ${s.boss}x`],
    [s.booted ? 8 : 0, 'Got booted'], [s.sucked ? 8 : 0, 'Sucked out'], [s.missed ? 7 : 0, 'Missed the jet'],
    [s.charred ? 6 : 0, 'Charred'], [s.off ? 6 : 0, 'Blown off'], [s.flat >= 1 ? 4 + s.flat : 0, pl(s.flat, 'Flattened', 'Flattened Nx')],
    [s.splat ? 5 : 0, 'Pulled late'], [s.blown ? 4 + s.blown : 0, pl(s.blown, 'Ate a grenade', 'Ate N grenades')], [s.plant >= 6 ? 3 : 0, 'Planted it'],
    [s.kos ? s.kos : 0, pl(s.kos, '1 KO', 'N KOs')], [s.hits ? s.hits : 0, pl(s.hits, '1 goon shot', 'N goons shot')],
  ].filter(x => x[0] > 0).sort((a, b) => b[0] - a[0]);
  return c.length ? c[0][1] : 'Screamed';
}
// a crew member's screw-ups, each one a sip
// (getting flattened by cargo and blown up by grenades count together, 2 at most)
export const goofs = s => (s.booted ? 1 : 0) + (s.missed ? 1 : 0) + (s.splat ? 1 : 0) + (s.off ? 1 : 0) + (s.charred ? 1 : 0) + Math.min(2, (s.flat || 0) + (s.blown || 0)) + (s.sucked ? 1 : 0);
// the drinks card: every screw-up is a sip (3 at most), the MVP hands out 3, the President's pick drinks 1 more.
// A FRESH review is a win for the whole crew.
export function tally(stats, { fresh, pick = [] } = {}) {
  const best = Math.max(0, ...stats.map(s => s.pts || 0)), mvp = best > 0 ? stats.find(s => (s.pts || 0) === best) : null;
  return stats.map(s => {
    const sips = Math.min(3, goofs(s)) + (pick.includes(s.id) ? 1 : 0);
    return { id: s.id, take: sips, give: s === mvp ? 3 : 0, win: !!fresh, note: pick.includes(s.id) ? (s === mvp ? 'MVP · Pres. pick' : 'Pres. pick') : (s === mvp ? 'MVP · ' : '') + credit(s), mvp: s === mvp };
  });
}
