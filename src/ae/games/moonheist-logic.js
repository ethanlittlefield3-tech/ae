// ---------- MOON HEIST: the parts of the movie that need no browser. Jobs, the script, crew names, the take, the moon's numbers, the drinks ----------
// Kept apart from moonheist.js so tests/logic.test.mjs can check them with plain node.

// every crook gets one job, handed out in this order (the first seven players). With fewer players the jobs nobody holds
// are dealt round the table again (coverFor), so every scene can be played by any crew from one to seven
export const ROLES = [
  { id: 'pilot', name: 'THE PILOT', short: 'PILOT', job: 'You steer the rocket, the landing and the getaway car.', color: '#3AA8FF' },
  { id: 'hacker', name: 'THE HACKER', short: 'HACKER', job: 'You turn off the gravity in the vault and open the first lock.', color: '#EDF3EA' },
  { id: 'muscle', name: 'THE MUSCLE', short: 'MUSCLE', job: 'You lift twice as hard when we take the diamond.', color: '#FFD23A' },
  { id: 'dealer', name: 'THE DEALER', short: 'DEALER', job: 'In the casino you can make the robots look away.', color: '#FF6FB5' },
  { id: 'roller', name: 'THE HIGH ROLLER', short: 'HIGH ROLLER', job: 'In the casino you can make the robots look away.', color: '#FF6A2B' },
  { id: 'engineer', name: 'THE ENGINEER', short: 'ENGINEER', job: 'Your laser counts double when we cut the glass.', color: '#57D26B' },
  { id: 'bagman', name: 'THE BAG MAN', short: 'BAG MAN', job: 'In the vault you can carry three things at once.', color: '#B07CFF' },
];
export const roleOf = id => ROLES.find(r => r.id === id);
export const rolesFor = n => ROLES.slice(0, Math.max(0, Math.min(ROLES.length, n))).map(r => r.id);
// who covers a job nobody holds: an index into the crew
export const coverFor = (id, n) => { const k = ROLES.findIndex(r => r.id === id); return n > 0 ? k % n : 0; };

// The movie, in order: one straight story, and one new thing to do in each scene. `story` says where we are, `how` who does
// what: [who, words], where who is ALL, or a job and everyone ELSE (each phone shows only its own line). The card with these
// words stays up until every phone has pressed READY, and the scene's clock starts after it. `obj` is the line that stays in
// the corner. len: seconds of play at full length (?mhlen= scales them). A scene with no `how` explains itself as it goes.
export const SCENES = [
  { id: 'pitch', no: 1, name: 'THE PLAN', story: 'We are robbing the only casino on the moon.', obj: 'NAME YOUR CREW', len: 30,
    how: [['1', 'Fly to the moon.'], ['2', 'Sneak into the casino.'], ['3', 'Empty the vault.'], ['4', 'Steal the Moon Diamond.'], ['5', 'Get home alive.']] },
  { id: 'launch', no: 2, name: 'LIFTOFF', story: 'Our rocket is two water heaters. Get it into space.', obj: 'KEEP THE POWER IN THE GREEN', lead: 'pilot', len: 34,
    how: [['pilot', 'Steer around the balloons.'], ['ELSE', 'Hold BURN for more power. Let go for less. Keep it in the green.']] },
  { id: 'landing', no: 3, name: 'TOUCHDOWN', story: 'There is the casino. Park on the green pad.', obj: 'LAND SLOWLY ON THE PAD', lead: 'pilot', len: 40,
    how: [['pilot', 'Steer through the green rings to the pad.'], ['ELSE', 'Hold BURN to slow down. Let go to drop faster. Keep the speed in the green.']] },
  { id: 'casino', no: 4, name: 'SNEAK IN', story: 'The vault is behind the STAFF DOOR. Robots guard the floor.', obj: 'GET TO THE STAFF DOOR', len: 50,
    how: [['ALL', 'Walk to the STAFF DOOR.'], ['ALL', 'In a red light? Hold ACT CASUAL and the robot ignores you.']] },
  { id: 'vault', no: 5, name: 'THE VAULT', story: 'We are in. Turn off the gravity and the money floats.', obj: 'PUT THE MONEY IN THE BAG', lead: 'hacker', len: 42,
    how: [['ALL', 'Touch the money to grab it. Tap THROW to send it to the bag.'], ['ALL', 'Stay away from the red guards.']] },
  { id: 'diamond', no: 6, name: 'THE MOON DIAMOND', story: 'The big one. It takes three steps, one at a time.', obj: 'STEAL THE DIAMOND', lead: 'muscle', len: 75,
    how: [['1', 'Everyone cuts the glass.'], ['2', 'Three of you open a lock each.'], ['3', 'Everyone lifts.']] },
  { id: 'buggy', no: 7, name: 'GETAWAY', story: 'The alarm is on! Drive to the escape pods.', obj: 'DRIVE TO THE ESCAPE PODS', lead: 'pilot', len: 42,
    how: [['pilot', 'Steer around the rocks.'], ['ELSE', 'Aim at the guard cars and tap THROW before they hit us.']] },
  { id: 'pods', no: 8, name: 'FLY HOME', story: 'One pod each. The bag tore and our money is floating away.', obj: 'GRAB THE CASH, DODGE THE ROCKS', len: 38,
    how: [['ALL', 'Fly into the green cash.'], ['ALL', 'A red ring means a rock is coming. Get out of it.']] },
  { id: 'chute', no: 9, name: 'SPLASHDOWN', story: 'Earth! Try to hit our own pool.', obj: 'PULL YOUR CHUTE IN THE GREEN', len: 14,
    how: [['ALL', 'Tap PULL once, when the needle is in the green.']] },
  { id: 'split', no: 10, name: 'THE SPLIT', story: 'Home. The robots knew we were coming. Who told them?', obj: 'FIND THE RAT', len: 40 },
];
// the lines of a scene's card that are for a crook with these jobs (its phone shows only these); both: a crew so small that
// the pilot also does what everyone else does
export function howFor(scene, jobs, both = false) {
  const how = scene.how || [], mine = how.filter(([w]) => jobs.includes(w));
  return how.filter(([w]) => w === 'ALL' || /^\d$/.test(w) || jobs.includes(w) || (w === 'ELSE' && (both || !mine.length))).map(([w, text]) => /^\d$/.test(w) ? `${w}. ${text}` : text);
}
// Is the crew done reading? ready: how many of the awake phones have pressed READY (of), t: seconds the card has been up,
// half: when more than half had. Nobody is waited for longer than max, and once most are ready the rest have six seconds.
export const READ = { min: 1, tail: 6, max: 22 };
export const cardDone = ({ ready, of, t, half = null, max = READ.max }) => t >= max || (of > 0 && ready >= of && t >= Math.min(READ.min, max)) || (half != null && t >= half + READ.tail);
// how long a line on the TV stays up: long enough to read it out loud
export const readTime = text => Math.max(2.4, 1.2 + String(text).split(/\s+/).length * 0.36);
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
export const SAFE_VY = 3.2, PAD_HALF = 3.8;
export function touchdown(vy, dx) {
  const v = Math.abs(Math.min(0, vy)), on = Math.abs(dx) <= PAD_HALF;
  if (v <= SAFE_VY * 0.7) return { grade: on ? 'perfect' : 'soft', on, crash: false };
  if (v <= SAFE_VY) return { grade: on ? 'good' : 'off', on, crash: false };
  if (v <= SAFE_VY * 1.6) return { grade: 'hard', on, crash: false };
  return { grade: 'crash', on, crash: true };
}
// The needle a crew holds together (the rocket's power, the laser): share is how much of the crew is holding its button.
// It climbs while most hold and sinks while most have let go, so everybody can simply answer what they see.
export const needle = (u, share, dt, up = 0.42, down = 0.38) => Math.max(0, Math.min(1, u + (share * (up + down) - down) * dt));
export const inBand = (v, band) => v >= band[0] && v <= band[1];
// the rocket's green band, t seconds into the flight: it starts low and wanders slowly
export const burnBand = t => { const mid = 0.52 - 0.12 * Math.cos(t * 0.32); return [mid - 0.18, mid + 0.18]; };
// who opens the three locks of the diamond: the hacker first, then the next ones round the table (nobody twice if it can be helped)
export const lockTurns = (hacker, n) => [0, 1, 2].map(k => (hacker + k) % Math.max(1, n));
// the chute: pulled when the altimeter (0..1, 1 = the top) is in this window
export const CHUTE = [0.22, 0.44];
export const chuteGrade = a => a > CHUTE[1] + 0.25 ? 'early' : a > CHUTE[1] ? 'bit early' : a >= CHUTE[0] ? 'perfect' : a > 0.06 ? 'late' : 'splat';

// the take the crew needs: it grows with the crew, since more hands carry more
export const target = n => 3000000 + 350000 * Math.max(1, n);
export const money = v => { const a = Math.abs(v), s = v < 0 ? '-' : ''; return a >= 1e6 ? s + '$' + (a / 1e6).toFixed(2).replace(/\.?0+$/, '') + 'M' : a >= 1000 ? s + '$' + Math.round(a / 1000) + 'K' : s + '$' + Math.round(a); };
// the front page: how the papers tell it, by the take against the target
export function headline(take, n, diamond = false) {
  const r = Math.max(0, take) / target(n);
  if (r >= 1.4) return { win: true, big: 'MOON ROBBED BLIND', sub: diamond ? 'The Moon Diamond is gone. The robots are very upset.' : 'The casino has nothing left. The robots are very upset.' };
  if (r >= 1) return { win: true, big: 'CASINO ON THE MOON HIT', sub: 'Crew lands in a backyard pool with the money.' };
  if (r >= 0.6) return { win: false, big: 'MOON THIEVES COME UP SHORT', sub: 'Most of the money is still floating in space.' };
  return { win: false, big: 'WORST SPACE HEIST EVER', sub: 'They came home with one casino chip.' };
}

// what each crook is remembered for: their biggest moment, good or bad (short: it sits on the drinks card)
export function credit(s) {
  const c = [
    [s.crash ? 9 : 0, 'Hit the moon'], [s.splat ? 8 : 0, 'Went splat'], [s.zaps >= 2 ? 4 + s.zaps : 0, `Zapped ${s.zaps}x`],
    [s.spotted >= 2 ? 4 + s.spotted : 0, `Spotted ${s.spotted}x`], [s.dents >= 3 ? 3 + s.dents : 0, `${s.dents} dents`],
    [s.hits >= 5 ? s.hits : 0, `${s.hits} cars hit`], [s.carried >= 4 ? s.carried : 0, `Bagged ${s.carried}`], [s.wrong >= 2 ? 3 + s.wrong : 0, 'Butterfingers'],
    [s.zaps ? 3 : 0, 'Zapped'], [s.spotted ? 3 : 0, 'Spotted'], [s.dents ? 2 : 0, 'Dented'], [s.hits ? s.hits : 0, s.hits === 1 ? '1 car hit' : `${s.hits} cars hit`], [s.carried ? s.carried : 0, `Bagged ${s.carried}`],
  ].filter(x => x[0] > 0).sort((a, b) => b[0] - a[0]);
  return c.length ? c[0][1] : 'Space tourist';
}
// a crook's screw-ups, each one a sip (3 at most counted in tally)
export const goofs = s => (s.crash ? 1 : 0) + (s.splat ? 1 : 0) + Math.min(2, s.zaps || 0) + Math.min(2, s.spotted || 0) + (s.dents >= 3 ? 1 : 0) + (s.wrong >= 2 ? 1 : 0);
// the drinks card: every screw-up a sip (3 at most), the top earner hands out 3, the rat drinks 1 more.
// The whole crew wins when the take reaches the target.
export function tally(stats, { win, rat = [] } = {}) {
  const best = Math.max(0, ...stats.map(s => s.pts || 0)), mvp = best > 0 ? stats.find(s => (s.pts || 0) === best) : null;
  return stats.map(s => {
    const isRat = rat.includes(s.id), sips = Math.min(3, goofs(s)) + (isRat ? 1 : 0);
    return { id: s.id, take: sips, give: s === mvp ? 3 : 0, win: !!win, note: isRat ? (s === mvp ? 'MVP · The rat' : 'The rat') : (s === mvp ? 'Top earner' : credit(s)), mvp: s === mvp };
  });
}
