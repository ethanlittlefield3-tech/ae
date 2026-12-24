// ---------- WILD WEST TRAIN JOB: the parts of the movie that need no browser. The script, the bounty, the split and the drinks ----------
// Kept apart from trainjob.js so tests/logic.test.mjs can check them with plain node.

// the movie, in order. len: seconds at full length (the TV page scales them with ?tjlen=)
export const SCENES = [
  { id: 'ride', no: 1, name: 'THE RIDE', tag: 'THE GOLD TRAIN WAITS FOR NOBODY.', obj: 'CATCH THE TRAIN AND JUMP ON', len: 32 },
  { id: 'roof', no: 2, name: 'THE ROOF', tag: 'MIND YOUR HEADS.', obj: 'PUNCH THE GUARDS OFF. DUCK FOR BRIDGES', len: 38 },
  { id: 'safe', no: 3, name: 'THE EXPRESS CAR', tag: 'ONE SAFE. TOO MUCH DYNAMITE.', obj: 'BLOW UP THE SAFE. GRAB THE GOLD', len: 34 },
  { id: 'posse', no: 4, name: 'THE POSSE', tag: 'THE LAW HAS HORSES TOO.', obj: 'SHOOT THEIR HATS OFF', len: 38 },
  { id: 'steam', no: 5, name: 'FULL STEAM', tag: 'NOBODY HERE CAN DRIVE A TRAIN.', obj: 'SHOVEL COAL. KEEP THE BAR GREEN', len: 28 },
  { id: 'bridge', no: 6, name: 'THE BRIDGE', tag: 'WE PUT DYNAMITE ON IT. JUST IN CASE.', obj: 'BLOW IT UP JUST BEFORE THEY CROSS', len: 24 },
  { id: 'crash', no: 7, name: 'END OF THE LINE', tag: 'THE BRAKES WERE MORE OF A SUGGESTION.', obj: 'JUMP WHEN THE BAR IS GREEN', len: 14 },
  { id: 'street', no: 8, name: 'MAIN STREET', tag: 'DRY GULCH. POPULATION: ANGRY.', obj: 'SHOOT THEIR HATS OFF. DUCK TO HIDE', len: 40 },
  { id: 'noon', no: 9, name: 'HIGH NOON', tag: "THIS TOWN AIN'T BIG ENOUGH.", obj: 'TAP WHEN THE TV SAYS DRAW', len: 34 },
  { id: 'split', no: 10, name: 'THE SPLIT', tag: 'HONOR AMONG THIEVES. ALLEGEDLY.', obj: 'SPLIT THE GOLD OR TAKE IT ALL', len: 40 },
];
// what everyone reads as a scene with new buttons starts: the goal (also on the TV), then a line a control
export const BRIEF = {
  ride: ['Ride up next to the train and jump on.', 'Stick up: go faster\nStick left, right: steer\nHOP: over rocks\nJUMP: shows up next to the train'],
  roof: ['Punch the guards off the train. Do not fall off.', 'Stick: move\nPUNCH: tap it\nDUCK: hold it when a low bridge comes'],
  safe: ['Blow up the safe, then grab the gold.', 'PACK IT: tap at the safe until the bar is green\nThen run to a gold ring\nDIVE: grab gold, or tackle'],
  posse: ['Riders are after you. Shoot their hats off.', 'Stick: aim\nFIRE: tap it'],
  steam: ['Drive the train. Keep the bar in the green.', 'SHOVEL: more coal, more speed. Too much blows up\nWHISTLE: tap it when a cow is on the track'],
  bridge: ['Blow up the bridge just before their train crosses it.', 'PLUNGE: half of you must push it\nToo early or too late pays less.'],
  crash: ['The train will crash. Jump off when the bar is green.', 'JUMP: tap it on green, not before'],
  street: ['Shoot the hats off everyone in the street.', 'Stick: aim\nFIRE: tap it\nDUCK: hold it to hide when they aim at you'],
  noon: ['Be faster than the Sheriff.', 'DRAW: tap it when the TV says DRAW!\nToo early? You shoot your own foot.\nAny other word is a trick.'],
};
export const sceneIndex = id => SCENES.findIndex(s => s.id === id);

// the bounty in dollars, the way a wanted poster writes it
export const money = d => (d < 0 ? '-$' : '$') + Math.round(Math.abs(d)).toLocaleString('en-US');

// the bounty the gang needs for a LEGEND ending: it grows with the gang, since more hands commit more crimes
export const target = n => 5000 + 1500 * Math.max(1, n);
// the verdict: the gang's bounty against the target. 60% or more is a LEGEND.
export function review(bounty, n) {
  const pct = Math.max(5, Math.min(99, Math.round(10 + 90 * Math.max(0, bounty) / target(n))));
  const legend = pct >= 60;
  const quote = pct >= 90 ? '"THEY WRITE SONGS ABOUT THIS GANG."' : pct >= 75 ? '"THE MOST WANTED MEN IN THE WEST."' : pct >= 60 ? '"DANGEROUS. ALSO VERY STUPID."' : pct >= 40 ? '"THE SHERIFF LAUGHED."' : '"WANTED: FOR LOITERING."';
  return { pct, legend, quote };
}

// THE SPLIT: everyone picks, in secret, to split the gold or take it all.
// Nobody takes it: honor among thieves. One takes it: they ride off with it. Two or more: a standoff, and nobody gets it.
export function split(picks) {
  const thieves = picks.filter(p => p && p.take).map(p => p.id);
  return thieves.length === 0 ? { kind: 'honor', thieves } : thieves.length === 1 ? { kind: 'thief', thieves } : { kind: 'standoff', thieves };
}
// each one's share of the haul after the split (ids in the same order as picks)
export function shares(picks, haul) {
  const r = split(picks), ids = picks.map(p => p.id), out = Object.fromEntries(ids.map(id => [id, 0]));
  if (r.kind === 'honor') { const each = Math.floor(haul / Math.max(1, ids.length)); for (const id of ids) out[id] = each; }
  else if (r.kind === 'thief') out[r.thieves[0]] = haul;
  else { const honest = ids.filter(id => !r.thieves.includes(id)), each = honest.length ? Math.floor(haul / honest.length) : 0; for (const id of honest) out[id] = each; }
  return out;
}

// what each outlaw is remembered for: their biggest moment, good or bad (16 letters at most: it sits on the drinks card)
export function credit(s) {
  const pl = (k, one, many) => (k === 1 ? one : many.replace('N', k));
  const c = [
    [s.fast >= 2 ? 10 + s.fast : 0, 'Fastest gun'], [s.dyn ? 8 + s.dyn : 0, pl(s.dyn, 'Shot dynamite', 'Shot N dynamite')], [s.guards >= 3 ? s.guards * 2 : 0, `${s.guards} guards off`],
    [s.hats >= 4 ? s.hats * 2 : 0, `${s.hats} hats`], [s.gold >= 6 ? s.gold : 0, `${s.gold} gold bars`], [s.perfect ? 9 : 0, 'Blew the bridge'],
    [s.foot ? 9 : 0, 'Shot own foot'], [s.rode ? 8 : 0, 'Rode it in'], [s.lassoed ? 8 : 0, 'Got lassoed'], [s.charred ? 7 : 0, 'Charred'],
    [s.fell ? 6 : 0, 'Fell off'], [s.bucked ? 6 : 0, 'Bucked off'], [s.prickled ? 5 : 0, 'Prickled'], [s.clothes ? 4 + s.clothes : 0, pl(s.clothes, 'Clotheslined', 'Clotheslined Nx')],
    [s.hatoff ? 3 + s.hatoff : 0, pl(s.hatoff, 'Lost a hat', 'Lost N hats')], [s.early ? 5 : 0, 'Jumped the gun'], [s.fast ? 4 : 0, 'Beat the Sheriff'],
    [s.guards ? s.guards : 0, pl(s.guards, '1 guard off', 'N guards off')], [s.hats ? s.hats : 0, pl(s.hats, '1 hat', 'N hats')], [s.gold ? s.gold * 0.6 : 0, pl(s.gold, '1 gold bar', 'N gold bars')],
  ].filter(x => x[0] > 0).sort((a, b) => b[0] - a[0]);
  return c.length ? c[0][1] : 'Held the horses';
}
// an outlaw's screw-ups, each one a sip
// (falling off a horse, clotheslines and falling off the train, and losing hats each count 2 at most)
export const goofs = s => (s.lassoed ? 1 : 0) + Math.min(1, (s.prickled || 0) + (s.bucked || 0)) + Math.min(2, (s.clothes || 0) + (s.fell || 0)) + (s.charred ? 1 : 0)
  + Math.min(2, s.hatoff || 0) + (s.foot ? 1 : 0) + (s.rode ? 1 : 0) + (s.early ? 1 : 0);
// the drinks card: every screw-up is a sip (3 at most), the MOST WANTED (top bounty) hands out 3.
// The split: a lone thief hands out 2 and the rest drink 1 for trusting them; in a standoff every thief drinks 2.
// A LEGEND ending is a win for the whole gang, except a thief caught in a standoff; a lone thief always wins.
export function tally(stats, { legend, split: sp = { kind: 'honor', thieves: [] } } = {}) {
  const best = Math.max(0, ...stats.map(s => s.pts || 0)), mvp = best > 0 ? stats.find(s => (s.pts || 0) === best) : null;
  return stats.map(s => {
    const thief = sp.thieves.includes(s.id), lone = sp.kind === 'thief' && thief, stand = sp.kind === 'standoff' && thief;
    const sips = Math.min(3, goofs(s)) + (sp.kind === 'thief' && !thief ? 1 : 0) + (stand ? 2 : 0);
    const note = lone ? 'Took it all' : stand ? 'Greedy' : s === mvp ? 'Most wanted' : credit(s);
    return { id: s.id, take: sips, give: (s === mvp ? 3 : 0) + (lone ? 2 : 0), win: lone || (!!legend && !stand), note: note.slice(0, 16), mvp: s === mvp };
  });
}

// the Sheriff's draw at HIGH NOON gets quicker every round (seconds after DRAW!)
// (a quick thumb is 0.3 s, and the TV's own picture and the phone's way back cost another 0.1 to 0.15)
export const sheriffDraw = (round, rnd = Math.random) => Math.max(0.36, 0.7 - round * 0.09 + (rnd() - 0.5) * 0.1);
// THE BRIDGE: how close to the charges the posse's train was when it blew. at: the train's distance before the charges
// (below 0: past them). Answers the grade and the bounty for it.
export function bridgeGrade(at) {
  if (at < 0) return { k: 'late', pay: 300, line: 'THEY MADE IT ACROSS' };
  if (at < 7) return { k: 'perfect', pay: 2600, line: 'RIGHT ON THE EDGE' };
  if (at < 22) return { k: 'good', pay: 1600, line: 'THE BRIDGE IS GONE' };
  return { k: 'early', pay: 700, line: 'A LITTLE EARLY' };
}
