// ---------- STANDOFF: the rules that need no browser. Who got shot, who is down, when it ends, what the bots do, the drinks ----------
// Kept apart from standoff.js so tests/logic.test.mjs can check them with plain node. Players are numbers (their place in the circle).

export const DUCKS = 2;        // ducks a gunslinger has for the whole game
export const NOON = 12, START_HOUR = 10; // the clock starts at ten; a round where nobody drops moves it an hour toward noon

// how many shots drop you this round: two, or one at HIGH NOON, or one in a duel (two left, each has only one shot)
export const need = (noon, alive) => noon || alive <= 2 ? 1 : 2;
// how many are left standing when the game ends: two winners with three or more players, one with fewer
export const target = n => n >= 3 ? 2 : 1;

// One round. alive: the numbers still standing. pick(i): a number to shoot, 'duck', or null (froze: no pick in time).
// A duck makes every shot at you miss. Answers each shot, the hits each one took, who drops, who froze.
export function resolve(alive, pick, nd) {
  const live = new Set(alive), hits = {}, by = {}, shots = [], froze = [], ducked = [];
  for (const i of alive) { hits[i] = 0; by[i] = []; }
  for (const i of alive) { const p = pick(i); if (p === 'duck') ducked.push(i); else if (p == null || !live.has(p) || p === i) froze.push(i); }
  for (const i of alive) {
    const p = pick(i); if (p === 'duck' || p == null || !live.has(p) || p === i) continue;
    const hit = !ducked.includes(p); shots.push({ from: i, to: p, hit });
    if (hit) { hits[p]++; by[p].push(i); }
  }
  const down = alive.filter(i => hits[i] >= nd);
  return { shots, hits, by, down, froze, ducked };
}

// Is it over after this round? standing: still up. fell: dropped this round by shots (not the ones who fell asleep).
// A round that leaves fewer than the target standing is a draw: the ones who dropped in it share the win with those still up.
// Past the last round the sheriff rides in: whoever took the fewest hits all game wins (all of them on a tie).
export function settle({ standing, fell, n, round, maxRounds, taken }) {
  const t = target(n);
  if (standing.length <= t) return { over: true, winners: standing.length < t ? [...standing, ...fell] : [...standing], draw: standing.length < t && fell.length > 0, why: 'last' };
  if (round >= maxRounds) { const few = Math.min(...standing.map(i => taken[i] || 0)); return { over: true, winners: standing.filter(i => (taken[i] || 0) === few), draw: false, why: 'sheriff' }; }
  return { over: false, winners: [], draw: false, why: '' };
}

// The clock: a quiet round (nobody dropped) moves it an hour; at noon it stays noon.
export const tick = (hour, quiet) => quiet ? Math.min(NOON, hour + 1) : hour;

// A bot's pick. me: its number; alive: everyone standing; ducks: its ducks left; grudge: who shot at it last round
// (numbers); aimedAt: how many aimed at it last round; lead: someone to gang up on (the most dangerous); rnd: 0..1.
export function botPick({ me, alive, ducks, grudge = [], aimedAt = 0, lead = null, rnd = Math.random }) {
  const others = alive.filter(i => i !== me); if (!others.length) return 'duck';
  if (ducks > 0 && aimedAt >= 2 && rnd() < 0.7) return 'duck';          // they came for me last time: get low
  if (ducks > 0 && others.length >= 4 && rnd() < 0.12) return 'duck';   // a nervous one now and then
  const g = grudge.filter(i => others.includes(i));
  if (g.length && rnd() < 0.55) return g[Math.floor(rnd() * g.length)]; // pay them back
  if (lead != null && others.includes(lead) && rnd() < 0.45) return lead; // the herd goes for the same one
  return others[Math.floor(rnd() * others.length)];
}

// The drinks. Each player: { down: round they dropped (0 = never), first: true for the first one down, slept: fell asleep,
// grazes: hits that did not drop them, drops: shots of theirs that helped drop someone, calls: right guesses from the
// undertaker's bench, win }. take: dropped 2 (first one down 3), a sip a graze. give: a winner 3, the best shot 2, a sip a right call.
export function tally(ps, n) {
  const best = Math.max(0, ...ps.map(p => p.drops)), deadeye = best > 0 && n > 1 ? ps.filter(p => p.drops === best) : [];
  return ps.map(p => ({
    take: Math.min(5, (p.down ? (p.first && n > 1 ? 3 : 2) : 0) + p.grazes),
    give: Math.min(5, (p.win && n > 1 ? 3 : 0) + (deadeye.includes(p) ? 2 : 0) + p.calls),
    deadeye: deadeye.includes(p),
  }));
}
