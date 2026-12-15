// ---------- HEIST: the parts of the movie that need no browser. Roles, the script, the crew names, the take and the drinks ----------
// Kept apart from heist.js so tests/logic.test.mjs can check them with plain node.

// every crook gets one job, handed out in this order (the first seven players). With fewer players, somebody covers the
// missing jobs: roleSeat() in heist.js gives a job nobody holds to a stand-in, so every scene can be played by anyone
export const ROLES = [
  { id: 'driller', name: 'THE DRILLER', short: 'DRILLER', job: 'Opens the vault. Keep the drill in the green.', color: '#3AA8FF' },
  { id: 'hacker', name: 'THE HACKER', short: 'HACKER', job: 'Types the codes, kills the lasers, cracks the time lock.', color: '#EDF3EA' },
  { id: 'muscle', name: 'THE MUSCLE', short: 'MUSCLE', job: 'Kicks grates, carries gold, flips desks.', color: '#FFD23A' },
  { id: 'inside', name: 'THE INSIDE MAN', short: 'INSIDE MAN', job: 'Works at the bank. Reads the codes. Nobody suspects him.', color: '#FF6FB5' },
  { id: 'decoy', name: 'THE DISTRACTION', short: 'DISTRACTION', job: 'Fake faints, firecrackers, general chaos.', color: '#FF6A2B' },
  { id: 'bagman', name: 'THE BAG MAN', short: 'BAG MAN', job: 'Holds the bags. Throws the bags. Is mostly bag.', color: '#B07CFF' },
  { id: 'wheel', name: 'THE WHEELMAN', short: 'WHEELMAN', job: 'Drives the van. Both times.', color: '#57D26B' },
];
export const roleOf = id => ROLES.find(r => r.id === id);
export const rolesFor = n => ROLES.slice(0, Math.max(0, Math.min(ROLES.length, n))).map(r => r.id);
// who covers a job nobody holds: the jobs are dealt round the table again, so with 3 players the inside man is seat 0,
// the distraction seat 1, and so on. Answers a seat index.
export const coverFor = (id, n) => { const k = ROLES.findIndex(r => r.id === id); return n > 0 ? k % n : 0; };

// the movie, in order. lead: whose scene it is (they get the special button). len: seconds at full length (?hslen= scales)
export const SCENES = [
  { id: 'pitch', no: 1, name: 'THE PITCH', tag: 'A GARAGE. A BLUEPRINT. A TERRIBLE IDEA.', obj: 'PICK A CREW NAME', len: 30 },
  { id: 'ride', no: 2, name: 'THE RIDE OVER', tag: 'OBEY ALL TRAFFIC LAWS. FOR NOW.', obj: 'DRIVE · DUCK WHEN THE COPS PASS', lead: 'wheel', len: 32 },
  { id: 'lobby', no: 3, name: 'ACT NATURAL', tag: 'LATE NIGHT BANKING. VERY NORMAL CUSTOMERS.', obj: 'SNEAK TO THE STAFF DOOR · FREEZE WHEN HE LOOKS', lead: 'decoy', len: 40 },
  { id: 'code', no: 4, name: 'THE CODE', tag: 'THE MANAGER WRITES HIS CODE ON A STICKY NOTE.', obj: 'INSIDE MAN READS IT · HACKER TYPES IT · EVERYONE ELSE TALKS', lead: 'hacker', len: 38 },
  { id: 'vents', no: 5, name: 'THE VENTS', tag: 'IT IS A TIGHT SQUEEZE. FOR SOME MORE THAN OTHERS.', obj: 'CRAWL ▶ · MIND THE FANS', lead: 'muscle', len: 38 },
  { id: 'lasers', no: 6, name: 'THE LASER HALL', tag: 'THEY ARE REAL LASERS. THEY HURT.', obj: 'CROSS THE HALL · DON\'T TOUCH THE RED', lead: 'hacker', len: 38 },
  { id: 'door', no: 7, name: 'THE VAULT DOOR', tag: 'FORTY TONNES OF SWISS STEEL.', obj: 'DRILL IN THE GREEN · CRACK THE TIME LOCK · KEEP IT COOL', lead: 'driller', len: 44 },
  { id: 'vault', no: 8, name: 'THE VAULT', tag: 'THE DOOR IS ON A TIMER. IT IS ALREADY CLOSING.', obj: 'GRAB IT ALL · GET OUT BEFORE IT SHUTS', lead: 'bagman', len: 44 },
  { id: 'alarm', no: 9, name: 'SILENT ALARM', tag: 'THE MANAGER HAD A SECOND BUTTON.', obj: 'MAKE IT RAIN ON THE COPS', lead: 'decoy', len: 40 },
  { id: 'roof', no: 10, name: 'THE ROOF', tag: 'THE VAN IS ACROSS THE STREET. SO: ZIP LINE.', obj: 'DODGE THE SPOTLIGHT · BRAKE ON THE PLATFORM', lead: 'muscle', len: 36 },
  { id: 'chase', no: 11, name: 'THE CHASE', tag: 'EVERY COP IN THE CITY. AND A HELICOPTER.', obj: 'DRIVE · THROW STUFF OUT THE BACK', lead: 'wheel', len: 52 },
  { id: 'split', no: 12, name: 'THE SPLIT', tag: 'BACK IN THE GARAGE. SOMEBODY TALKED.', obj: 'FIND THE RAT', len: 40 },
];
export const sceneIndex = id => SCENES.findIndex(s => s.id === id);

// crew names: everyone is offered three, the most picked one goes on the front page
export const NAMES = ['THE WET BANDITS', 'THE BREAKFAST CLUB', 'THE NIGHT SHIFT', 'THE SOCKS', 'THE B TEAM', 'THE SEVEN DWARVES',
  'THE LOOSE CHANGE', 'THE OVERDRAFTS', 'THE LATE FEES', 'THE BAD DECISIONS', 'THE COUPON BOYS', 'THE ATM MACHINES', 'THE HOT POCKETS', 'THE DAD BODS'];
// three different names for one phone, from the game's own shuffle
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
// the crewmate the room voted for (ids). Everyone tied at the top is picked; nobody voted, nobody picked.
export function voted(votes) {
  const n = new Map(); for (const v of votes) if (v != null) n.set(v, (n.get(v) || 0) + 1);
  const top = Math.max(0, ...n.values()); return top ? [...n.keys()].filter(k => n.get(k) === top) : [];
}
// a four digit code with no digit twice in a row (so the keypad never needs the same key twice)
export function makeCode(rnd, k = 4) { let s = ''; while (s.length < k) { const d = String(Math.floor(rnd() * 10)); if (d !== s[s.length - 1]) s += d; } return s; }

// the take the crew needs: it grows with the crew, since more hands carry more
export const target = n => 300000 + 50000 * Math.max(1, n);
export const money = v => { const a = Math.abs(v), s = v < 0 ? '-' : ''; return a >= 1e6 ? s + '$' + (a / 1e6).toFixed(2).replace(/\.?0+$/, '') + 'M' : a >= 1000 ? s + '$' + Math.round(a / 1000) + 'K' : s + '$' + Math.round(a); };
// the front page: how the papers tell it, by the take against the target
export function headline(take, n) {
  const r = Math.max(0, take) / target(n);
  if (r >= 1.4) return { win: true, big: 'BANK ROBBED BLIND', sub: 'Police baffled. Bank baffled. Robbers also baffled.' };
  if (r >= 1) return { win: true, big: 'BANK GETS HIT', sub: 'Crew escapes with the money, the manager\'s fern and a cop\'s hat.' };
  if (r >= 0.6) return { win: false, big: 'ROBBERS FLEE WITH CHANGE', sub: 'Most of it was in coins. The van is very heavy now.' };
  return { win: false, big: 'WORST HEIST EVER', sub: 'Crew steals one pen (chained). Police are laughing too hard to chase.' };
}

// what each crook is remembered for: their biggest moment, good or bad (short: it sits on the drinks card)
export function credit(s) {
  const c = [
    [s.locked ? 9 : 0, 'Locked in vault'], [s.splat ? 8 : 0, 'Billboarded'], [s.zaps >= 2 ? 4 + s.zaps : 0, `Zapped ${s.zaps}x`],
    [s.spotted >= 2 ? 4 + s.spotted : 0, `Spotted ${s.spotted}x`], [s.fan ? 5 : 0, 'Fan to the face'], [s.stuck ? 6 : 0, 'Stuck in vent'],
    [s.hits >= 5 ? s.hits : 0, `${s.hits} cops hit`], [s.carried >= 4 ? s.carried : 0, `Carried ${s.carried}`], [s.wrong >= 2 ? 3 + s.wrong : 0, 'Fat fingers'],
    [s.zaps ? 3 : 0, 'Zapped'], [s.spotted ? 3 : 0, 'Spotted'], [s.hits ? s.hits : 0, s.hits === 1 ? '1 cop hit' : `${s.hits} cops hit`], [s.carried ? s.carried : 0, `Carried ${s.carried}`],
  ].filter(x => x[0] > 0).sort((a, b) => b[0] - a[0]);
  return c.length ? c[0][1] : 'Lookout';
}
// a crook's screw-ups, each one a sip (3 at most counted in tally)
export const goofs = s => (s.locked ? 1 : 0) + (s.splat ? 1 : 0) + Math.min(2, s.zaps || 0) + Math.min(2, s.spotted || 0) + (s.fan ? 1 : 0) + (s.stuck ? 1 : 0) + (s.wrong >= 2 ? 1 : 0);
// the drinks card: every screw-up a sip (3 at most), the top earner hands out 3, the rat drinks 1 more.
// The whole crew wins when the take reaches the target.
export function tally(stats, { win, rat = [] } = {}) {
  const best = Math.max(0, ...stats.map(s => s.pts || 0)), mvp = best > 0 ? stats.find(s => (s.pts || 0) === best) : null;
  return stats.map(s => {
    const isRat = rat.includes(s.id), sips = Math.min(3, goofs(s)) + (isRat ? 1 : 0);
    return { id: s.id, take: sips, give: s === mvp ? 3 : 0, win: !!win, note: isRat ? (s === mvp ? 'MVP · The rat' : 'The rat') : (s === mvp ? 'Mastermind' : credit(s)), mvp: s === mvp };
  });
}
