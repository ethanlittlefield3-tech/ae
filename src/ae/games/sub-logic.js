// ---------- SUBMARINE: the parts of the movie that need no browser. The script, the steering, the gauges, the votes, the review and the drinks ----------
// Kept apart from sub.js so tests/logic.test.mjs can check them with plain node.

// the movie, in order. len: seconds at full length (the TV page scales them with ?sblen=)
export const SCENES = [
  { id: 'dive', no: 1, name: 'DIVE! DIVE!', tag: 'BOUGHT AT A POLICE AUCTION.', obj: 'GET DOWN A HATCH', len: 16 },
  { id: 'quiet', no: 2, name: 'SILENT RUNNING', tag: 'THERE IS A DESTROYER UP THERE.', obj: 'WALK SLOW. CATCH WHAT FALLS', len: 34 },
  { id: 'charges', no: 3, name: 'DEPTH CHARGES', tag: 'THEY HEARD THE PAN.', obj: 'PATCH THE LEAKS', len: 34 },
  { id: 'duel', no: 4, name: 'TORPEDO DUEL', tag: 'A GOLD SUBMARINE. OF COURSE.', obj: 'SINK THE GOLD SUB', len: 46 },
  { id: 'flood', no: 5, name: 'FLOODING', tag: 'HIS LAST TORPEDO GOT US.', obj: 'OPEN DOORS. SEAL THEM BEHIND YOU', len: 32 },
  { id: 'crush', no: 6, name: 'CRUSH DEPTH', tag: 'GOING DOWN. FAST.', obj: 'PRESS BLOW ON THE GREEN', len: 28 },
  { id: 'dark', no: 7, name: 'LIGHTS OUT', tag: 'SOMETHING IS ON THE HULL.', obj: 'BURN THE TENTACLES WITH LIGHT', len: 36 },
  { id: 'board', no: 8, name: 'BOARDED', tag: 'IT GOT IN.', obj: 'PUNCH THE TENTACLES', len: 38 },
  { id: 'kraken', no: 9, name: 'THE KRAKEN', tag: 'MOTHER.', obj: 'SHOOT THE KRAKEN IN THE EYES', len: 62 },
  { id: 'surface', no: 10, name: 'SURFACE', tag: 'AIR. SWEET, SALTY AIR.', obj: 'NAME THE SEQUEL', len: 34 },
];
// what everyone reads as a scene with new buttons starts: the goal (also on the TV), then a line a control
export const BRIEF = {
  dive: ['Get everyone down a hatch when the alarm goes.', 'Stick: run to a hatch\nDIVE IN: tap it at the hatch\nOnly one fits at a time.'],
  quiet: ['Be quiet. There is a warship above you.', 'Stick: walk. Push it only a little\nCATCH: tap it on a ring when something falls\nAbout to sneeze? Hold the button.'],
  charges: ['Patch every leak before the sub fills up.', 'Stick: run to a leak\nPATCH: hold it\nBig leaks need two people.'],
  duel: ['Sink the gold sub. Dodge its red torpedoes.', 'Stick: steer. The sub goes where most of you point\nFIRE: shoot when the sight is green'],
  flood: ['Run right, away from the water. Every door is shut.', 'CRANK IT: mash it to open a door\nSEAL IT: mash it to shut the door when everyone is through\nJUMP: over junk'],
  crush: ['The sub is sinking. Press BLOW when the needle is on green.', 'Stick: run to a red wheel\nBLOW: once on every green\nMiss the green and you lose time.'],
  dark: ['Tentacles are on the sub. Burn them off with light.', 'Stick: aim your flashlight\nLIGHT: hold it on a tentacle\nA big eye? All shine on it.'],
  board: ['Tentacles got in. Punch them all.', 'Stick: move\nPUNCH: stand close and tap\nGrabbed? Mash WRIGGLE.'],
  kraken: ['Shoot the kraken in the eyes. Get out of the red lane.', 'Stick: steer. The sub goes where most of you point\nFIRE: shoot when the sight is green\nGrabbed? Mash SHAKE.'],
};
export const sceneIndex = id => SCENES.findIndex(s => s.id === id);

// the sequel's title: every phone picks one of three, the most picked goes on the poster
export const SEQUELS = [
  'SINK HARDER', 'SUB-MERGED', 'TWENTY THOUSAND LEAGUES UNDER THE INFLUENCE', 'DEEPER, DUMBER', 'THE KRAKEN STRIKES BACK', 'BOTTOM FEEDERS',
  'HULL BREACH', 'RETURN OF THE GOOSE', 'PERISCOPE UP', 'BLOW THE TANKS', 'BATHTUB BATTLE', 'DAVY JONES WANTS HIS SUB BACK',
  'BABY KRAKEN', 'SEA LEGS', 'SALT IN THE WOUND', 'NO WINDOWS DOWN THERE',
];
// what the Skipper asks the crew: everyone points at a crewmate, the one picked drinks
export const BLAME = [
  'Who made the noise that got us depth charged?',
  'Who used my toothbrush to scrub the torpedo tubes?',
  'Which one of you flooded the galley?',
  'Who is paying for the new submarine?',
  'Who screamed louder than the kraken?',
  'Who should never touch a periscope again?',
  'Which one of you tried to pet the tentacle?',
  'Who smells most like squid right now?',
  'Who would trade the whole crew for a gold submarine?',
  'Who do I NOT trust with the torpedo button?',
];

// three different picks out of a list for one phone, from the seat's own little shuffle
export function picksFor(rnd, len, k = 3) {
  const a = [...Array(len).keys()];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a.slice(0, Math.min(k, len));
}
// the one picked most; a tie goes to whoever picked first
export function topPick(picks) {
  const n = new Map(), first = new Map();
  picks.forEach((q, i) => { if (q == null || q < 0) return; n.set(q, (n.get(q) || 0) + 1); if (!first.has(q)) first.set(q, i); });
  let best = -1; for (const [q, k] of n) if (best < 0 || k > n.get(best) || (k === n.get(best) && first.get(q) < first.get(best))) best = q;
  return best;
}
// the crewmate the room pointed at (ids). Everyone tied at the top is picked; nobody voted, nobody picked.
export function voted(votes) {
  const n = new Map(); for (const v of votes) if (v != null) n.set(v, (n.get(v) || 0) + 1);
  const top = Math.max(0, ...n.values()); return top ? [...n.keys()].filter(k => n.get(k) === top) : [];
}

// everyone steers the sub at once: the stick that wins is the average of the sticks being pushed, so the room has to agree.
// A small dead zone per stick, so a thumb resting on the glass does not drag the boat, and a thumb at rest leaves it to the
// others: once half the crew is pushing they have the whole boat. Fewer than that move it by their share.
export function steer(sticks, dead = 0.18) {
  let x = 0, y = 0, k = 0, on = 0;
  for (const s of sticks) { if (!s) continue; k++; const m = Math.hypot(s.x || 0, s.y || 0); if (m < dead) continue; on++; const f = Math.min(1, (m - dead) / (1 - dead)) / m; x += (s.x || 0) * f; y += (s.y || 0) * f; }
  const d = Math.max(on, k / 2); return on ? { x: x / d, y: y / d } : { x: 0, y: 0 };
}

// SILENT RUNNING: how much noise a step makes. Creeping (a light thumb) is nearly silent; running is loud.
export const noiseOf = speed => (speed < 1.4 ? 0.06 * speed : 0.08 + (speed - 1.4) * (speed - 1.4) * 0.22);

// CRUSH DEPTH: the needle sweeps back and forth; a press is good when it is inside the green
export const needleAt = (t, period = 1.6) => { const u = (t / period) % 2; return u < 1 ? u : 2 - u; };
export const GREEN = [0.4, 0.62];
// the green moves to another place after every second sweep (the same places every time, so a retake is learnable)
const AT = [0.51, 0.66, 0.36, 0.56, 0.3, 0.7, 0.46];
export const greenOf = cyc => { const c = AT[(Math.max(0, cyc) >> 1) % AT.length], w = (GREEN[1] - GREEN[0]) / 2; return [c - w, c + w]; };
export const inGreen = (v, zone = GREEN) => v >= zone[0] && v <= zone[1];
// metres one good blow lifts the boat: shared out so a small crew and a big one need about as long
export const blowLift = n => 50 / (Math.max(1, n) + 0.4);

// the box office the crew has to earn for a perfect review: it grows with the crew, since more hands earn more
export const target = n => 165 + 38 * Math.max(1, n);
// the review: box office (in millions) against the target. 60% or more is FRESH.
export function review(box, n) {
  const pct = Math.max(8, Math.min(99, Math.round(12 + 88 * Math.max(0, box) / target(n))));
  const fresh = pct >= 60;
  const quote = pct >= 90 ? '"DEEPLY STUPID. DEEPLY GREAT."' : pct >= 75 ? '"IT HOLDS ITS BREATH AND SO DO YOU."' : pct >= 60 ? '"WET. LOUD. WE LOVED IT."' : pct >= 40 ? '"SANK SOMEWHERE AROUND THE MIDDLE."' : '"STRAIGHT TO THE BOTTOM."';
  return { pct, fresh, quote };
}
export const money = m => '$' + (Math.abs(m) >= 1000 ? (m / 1000).toFixed(2) + 'B' : m.toFixed(1) + 'M');

// what each crew member is remembered for: their biggest moment, good or bad (short: it sits on the drinks card)
export function credit(s) {
  const pl = (k, one, many) => (k === 1 ? one : many.replace('N', k));
  const c = [
    [s.final ? 9 : 0, 'Final torpedo'], [s.eyes >= 2 ? 6 + s.eyes : 0, `${s.eyes} eye shots`], [s.hits >= 3 ? s.hits * 1.5 : 0, `${s.hits} torpedo hits`],
    [s.kos >= 2 ? s.kos * 2 : 0, `${s.kos} tentacles KO`], [s.burns >= 3 ? s.burns * 1.5 : 0, `Burned ${s.burns}`], [s.patched >= 3 ? s.patched * 1.5 : 0, `Patched ${s.patched}`],
    [s.dragged ? 8 : 0, 'Dragged out'], [s.wet ? 7 : 0, 'Left on deck'], [s.achoo ? 7 : 0, 'Sneezed'], [s.clang ? 5 + s.clang : 0, pl(s.clang, 'Dropped a pan', 'Dropped N pans')],
    [s.loud ? 6 : 0, 'Too loud'], [s.soaked ? 5 : 0, 'Soaked'], [s.wrong >= 3 ? 4 + s.wrong / 2 : 0, 'Bad timing'], [s.sealed ? 4 + s.sealed : 0, pl(s.sealed, 'Sealed a door', 'Sealed N doors')],
    [s.catches ? 3 + s.catches : 0, pl(s.catches, 'Caught a pan', 'Caught N things')], [s.blows >= 4 ? 3 : 0, 'Blew the tanks'], [s.grabbed ? 3 : 0, 'Got grabbed'],
    [s.hits ? s.hits : 0, pl(s.hits, '1 torpedo hit', 'N torpedo hits')], [s.kos ? s.kos : 0, pl(s.kos, '1 tentacle KO', 'N tentacle KOs')],
  ].filter(x => x[0] > 0).sort((a, b) => b[0] - a[0]);
  return c.length ? c[0][1] : 'Got seasick';
}
// a crew member's screw-ups, each one a sip
export const goofs = s => (s.wet ? 1 : 0) + (s.achoo ? 1 : 0) + Math.min(2, s.clang || 0) + (s.loud ? 1 : 0) + (s.soaked ? 1 : 0) + ((s.wrong || 0) >= 4 ? 1 : 0) + (s.dragged ? 1 : 0);
// the MVP's note: their moment if it fits beside MVP on the card (15 characters), else just MVP
const mvpNote = c => ('MVP · ' + c).length <= 15 ? 'MVP · ' + c : 'MVP';
// the drinks card: every screw-up is a sip (3 at most), the MVP hands out 3, the Skipper's pick drinks 1 more.
// A FRESH review is a win for the whole crew.
export function tally(stats, { fresh, pick = [] } = {}) {
  const best = Math.max(0, ...stats.map(s => s.pts || 0)), mvp = best > 0 ? stats.find(s => (s.pts || 0) === best) : null;
  return stats.map(s => {
    const sips = Math.min(3, goofs(s)) + (pick.includes(s.id) ? 1 : 0);
    return { id: s.id, take: sips, give: s === mvp ? 3 : 0, win: !!fresh, note: pick.includes(s.id) ? (s === mvp ? 'MVP · Blamed' : 'Skipper blamed') : s === mvp ? mvpNote(credit(s)) : credit(s), mvp: s === mvp };
  });
}
