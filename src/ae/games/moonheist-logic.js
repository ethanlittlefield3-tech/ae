// ---------- MOON HEIST: the parts of the movie that need no browser. Jobs, the script, crew names, the take, the moon's numbers, the drinks ----------
// Kept apart from moonheist.js so tests/logic.test.mjs can check them with plain node.

// every crook gets one job, handed out in this order (the first seven players). With fewer players the jobs nobody holds
// are dealt round the table again (coverFor), so every scene can be played by any crew from one to seven
export const ROLES = [
  { id: 'pilot', name: 'THE PILOT', short: 'PILOT', job: 'Flies the rocket, lands the lander, drives the buggy. Has never done any of it.', color: '#3AA8FF' },
  { id: 'hacker', name: 'THE HACKER', short: 'HACKER', job: 'Turns the gravity off. Cracks the ring lock. Types very fast.', color: '#EDF3EA' },
  { id: 'muscle', name: 'THE MUSCLE', short: 'MUSCLE', job: 'Lifts the diamond, flips the tables. Strong on the moon. Stronger on Earth.', color: '#FFD23A' },
  { id: 'dealer', name: 'THE DEALER', short: 'DEALER', job: 'Deals blackjack at the casino. Nobody suspects the dealer.', color: '#FF6FB5' },
  { id: 'roller', name: 'THE HIGH ROLLER', short: 'HIGH ROLLER', job: 'Bets big, loses bigger, keeps every robot watching.', color: '#FF6A2B' },
  { id: 'engineer', name: 'THE ENGINEER', short: 'ENGINEER', job: 'Cuts glass, opens hatches, built the rocket out of water heaters.', color: '#57D26B' },
  { id: 'bagman', name: 'THE BAG MAN', short: 'BAG MAN', job: 'Holds the bag. In zero gravity the bag holds him.', color: '#B07CFF' },
];
export const roleOf = id => ROLES.find(r => r.id === id);
export const rolesFor = n => ROLES.slice(0, Math.max(0, Math.min(ROLES.length, n))).map(r => r.id);
// who covers a job nobody holds: an index into the crew
export const coverFor = (id, n) => { const k = ROLES.findIndex(r => r.id === id); return n > 0 ? k % n : 0; };

// the movie, in order. lead: whose scene it is (they get the special button). len: seconds at full length (?mhlen= scales)
export const SCENES = [
  { id: 'pitch', no: 1, name: 'THE PITCH', tag: 'A BACKYARD IN FLORIDA. A ROCKET MADE OF WATER HEATERS.', obj: 'PICK A CREW NAME', len: 30 },
  { id: 'launch', no: 2, name: 'LIFTOFF', tag: 'ECONOMY CLASS IS A LAWN CHAIR BOLTED TO THE OUTSIDE.', obj: 'HOLD BURN IN THE GREEN · PILOT DODGES · LET GO AT STAGING', lead: 'pilot', len: 36 },
  { id: 'landing', no: 3, name: 'TOUCHDOWN', tag: 'THE CASINO HAS VALET PARKING. FOR SPACESHIPS.', obj: 'BURN TO SLOW DOWN · LAND SOFT ON THE VALET PAD', lead: 'pilot', len: 36 },
  { id: 'casino', no: 4, name: 'LUNA ROYALE', tag: 'THE ONLY CASINO ON THE MOON. THE ROBOTS ARE WATCHING.', obj: 'GET TO THE SERVICE AIRLOCK · PLAY THE SLOTS WHEN THEY LOOK', lead: 'roller', len: 42 },
  { id: 'moonwalk', no: 5, name: 'MOONWALK', tag: 'THE VAULT HAS A BACK DOOR. IT IS OUTSIDE.', obj: 'JUMP THE CRATERS · STAY OUT OF THE LIGHT · GRAB AIR', lead: 'engineer', len: 38 },
  { id: 'vault', no: 6, name: 'ZERO G', tag: 'NO GRAVITY. NO RULES. NO IDEA WHICH WAY IS UP.', obj: 'GRAB THE LOOT · THROW IT IN THE BAG · MIND THE SENTRIES', lead: 'bagman', len: 42 },
  { id: 'diamond', no: 7, name: 'THE MOON DIAMOND', tag: 'NINETY CARATS. ONE PEDESTAL. IT KNOWS WHAT IT WEIGHS.', obj: 'CUT THE GLASS · CRACK THE RINGS · KEEP THE SCALE IN THE GREEN', lead: 'muscle', len: 42 },
  { id: 'flip', no: 8, name: 'GRAVITY FLIP', tag: 'SECURITY FOUND THE BIG RED SWITCH.', obj: 'YOU ARE ON THE CEILING · SHOOT THE DRONES WITH CHIPS', lead: 'roller', len: 38 },
  { id: 'buggy', no: 9, name: 'THE MOON BUGGY', tag: 'SIX WHEELS. NO SEATBELTS. ONE-SIXTH GRAVITY.', obj: 'DRIVE TO THE POD BAY · THROW ROCKS AT THE ROVERS', lead: 'pilot', len: 46 },
  { id: 'pods', no: 10, name: 'ESCAPE PODS', tag: 'ONE POD EACH. THE BAG TORE. MONEY IS EVERYWHERE.', obj: 'DODGE THE ROCKS · GRAB THE FLOATING CASH', len: 40 },
  { id: 'reentry', no: 11, name: 'RE-ENTRY', tag: 'IT GETS HOT. THE MONEY IS VERY FLAMMABLE.', obj: 'KEEP YOUR SHIELD IN THE GREEN · PULL THE CHUTE IN TIME', len: 32 },
  { id: 'split', no: 12, name: 'THE SPLIT', tag: 'BACK IN THE BACKYARD. SOMEBODY TALKED.', obj: 'FIND THE RAT', len: 40 },
];
export const sceneIndex = id => SCENES.findIndex(s => s.id === id);

// crew names: everyone is offered three, the most picked one goes on the front page
export const NAMES = ['THE LUNATICS', 'THE SPACE CADETS', 'THE CRATER FACES', 'THE MOON PIES', 'THE ZERO G-MEN', 'THE HOUSTON PROBLEMS',
  'THE COSMIC DEBRIS', 'THE DARK SIDE', 'THE FULL MOONS', 'THE ROCKET SURGEONS', 'THE ORBITERS', 'THE BLUE CHEESE', 'THE SMALL STEPS', 'THE HALF MOONS'];
export function namesFor(rnd, k = 3) {
  const a = NAMES.map((_, i) => i);
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a.slice(0, k);
}
// the most picked; a tie goes to whoever picked first; nobody picked: -1
export function topPick(picks) {
  const n = new Map(), first = new Map();
  picks.forEach((q, i) => { if (q == null || q < 0) return; n.set(q, (n.get(q) || 0) + 1); if (!first.has(q)) first.set(q, i); });
  let best = -1; for (const [q, k] of n) if (best < 0 || k > n.get(best) || (k === n.get(best) && first.get(q) < first.get(best))) best = q;
  return best;
}
// the crewmate the room voted for (ids). Everyone tied at the top is picked; nobody voted, nobody picked
export function voted(votes) {
  const n = new Map(); for (const v of votes) if (v != null) n.set(v, (n.get(v) || 0) + 1);
  const top = Math.max(0, ...n.values()); return top ? [...n.keys()].filter(k => n.get(k) === top) : [];
}

// ---------- the moon's numbers ----------
// a lander's touchdown: how fast it came down (vy, negative is down) and how far from the middle of the pad
export const SAFE_VY = 3.2, PAD_HALF = 3.2;
export function touchdown(vy, dx) {
  const v = Math.abs(Math.min(0, vy)), on = Math.abs(dx) <= PAD_HALF;
  if (v <= SAFE_VY * 0.55) return { grade: on ? 'perfect' : 'soft', on, crash: false };
  if (v <= SAFE_VY) return { grade: on ? 'good' : 'off', on, crash: false };
  if (v <= SAFE_VY * 1.8) return { grade: 'hard', on, crash: false };
  return { grade: 'crash', on, crash: true };
}
// the burn: what share of the crew is holding BURN, against the green band
export const inBand = (v, band) => v >= band[0] && v <= band[1];
// the scale under the diamond: the band the needle must stay in, as it drifts over the scene (t in seconds)
export const scaleBand = (t, w = 0.34) => { const mid = 0.5 + Math.sin(t * 0.42) * 0.22 + Math.sin(t * 1.13 + 1) * 0.06; return [Math.max(0, mid - w / 2), Math.min(1, mid + w / 2)]; };
// the chute: pulled when the altimeter (0..1, 1 = the top) is in this window
export const CHUTE = [0.22, 0.42];
export const chuteGrade = a => a > CHUTE[1] + 0.25 ? 'early' : a > CHUTE[1] ? 'bit early' : a >= CHUTE[0] ? 'perfect' : a > 0.06 ? 'late' : 'splat';

// the take the crew needs: it grows with the crew, since more hands carry more
export const target = n => 2500000 + 300000 * Math.max(1, n);
export const money = v => { const a = Math.abs(v), s = v < 0 ? '-' : ''; return a >= 1e6 ? s + '$' + (a / 1e6).toFixed(2).replace(/\.?0+$/, '') + 'M' : a >= 1000 ? s + '$' + Math.round(a / 1000) + 'K' : s + '$' + Math.round(a); };
// the front page: how the papers tell it, by the take against the target
export function headline(take, n, diamond = false) {
  const r = Math.max(0, take) / target(n);
  if (r >= 1.4) return { win: true, big: 'MOON ROBBED BLIND', sub: diamond ? 'The Moon Diamond is gone. Astronomers report the moon looks "a bit duller".' : 'Casino robots report "emotional damage". The moon is fine.' };
  if (r >= 1) return { win: true, big: 'CASINO ON THE MOON HIT', sub: 'Crew splashes down in a backyard pool with the money, the chips and a robot\'s arm.' };
  if (r >= 0.6) return { win: false, big: 'MOON THIEVES COME UP SHORT', sub: 'Most of the money burned up on the way down. It is still falling on Ohio.' };
  return { win: false, big: 'WORST SPACE HEIST EVER', sub: 'Crew steals one casino chip and a free buffet coupon. Rocket was a water heater.' };
}

// what each crook is remembered for: their biggest moment, good or bad (short: it sits on the drinks card)
export function credit(s) {
  const c = [
    [s.crash ? 9 : 0, 'Hit the moon'], [s.splat ? 8 : 0, 'Went splat'], [s.burnt >= 2 ? 6 + s.burnt : 0, 'Well done'], [s.zaps >= 2 ? 4 + s.zaps : 0, `Zapped ${s.zaps}x`],
    [s.spotted >= 2 ? 4 + s.spotted : 0, `Spotted ${s.spotted}x`], [s.singed ? 5 : 0, 'Singed'], [s.gasp ? 5 : 0, 'Ran out of air'], [s.dents >= 3 ? 3 + s.dents : 0, `${s.dents} dents`],
    [s.hits >= 5 ? s.hits : 0, `${s.hits} bots hit`], [s.carried >= 4 ? s.carried : 0, `Bagged ${s.carried}`], [s.wrong >= 2 ? 3 + s.wrong : 0, 'Butterfingers'],
    [s.burnt ? 3 : 0, 'Toasted'], [s.zaps ? 3 : 0, 'Zapped'], [s.spotted ? 3 : 0, 'Spotted'], [s.dents ? 2 : 0, 'Dented'], [s.hits ? s.hits : 0, s.hits === 1 ? '1 bot hit' : `${s.hits} bots hit`], [s.carried ? s.carried : 0, `Bagged ${s.carried}`],
  ].filter(x => x[0] > 0).sort((a, b) => b[0] - a[0]);
  return c.length ? c[0][1] : 'Space tourist';
}
// a crook's screw-ups, each one a sip (3 at most counted in tally)
export const goofs = s => (s.crash ? 1 : 0) + (s.splat ? 1 : 0) + Math.min(2, s.burnt || 0) + Math.min(2, s.zaps || 0) + Math.min(2, s.spotted || 0) + (s.singed ? 1 : 0) + (s.gasp ? 1 : 0) + (s.dents >= 3 ? 1 : 0) + (s.wrong >= 2 ? 1 : 0);
// the drinks card: every screw-up a sip (3 at most), the top earner hands out 3, the rat drinks 1 more.
// The whole crew wins when the take reaches the target.
export function tally(stats, { win, rat = [] } = {}) {
  const best = Math.max(0, ...stats.map(s => s.pts || 0)), mvp = best > 0 ? stats.find(s => (s.pts || 0) === best) : null;
  return stats.map(s => {
    const isRat = rat.includes(s.id), sips = Math.min(3, goofs(s)) + (isRat ? 1 : 0);
    return { id: s.id, take: sips, give: s === mvp ? 3 : 0, win: !!win, note: isRat ? (s === mvp ? 'MVP · The rat' : 'The rat') : (s === mvp ? 'Mission boss' : credit(s)), mvp: s === mvp };
  });
}
