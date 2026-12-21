// ---------- the menu's order: what kind of game each one is, about how long it runs, and its short and long settings ----------
// Every game in the catalog has a KIND and MINS (tests/logic.test.mjs checks it). LEN is optional: a game that has no
// SHORT or no LONG plays its normal length then (one that ends by itself, like last one standing, needs none).
// LEN only sets switches the game already reads through ctx.opt (the test checks each name against the game's file); a
// value is a number or a function of the number of players. A switch in the TV's address still wins over it.

export const KINDS = [
  { id: 'all', name: 'EVERYONE FOR THEMSELVES', short: 'FREE FOR ALL', color: '#FF6A2B' },
  { id: 'one', name: 'ONE AGAINST THE REST', short: 'ONE VS ALL', color: '#FF4FD8' },
  { id: 'crew', name: 'ALL TOGETHER', short: 'CREW', color: '#7BD389' },
  { id: 'movie', name: 'MOVIE NIGHT', short: 'MOVIE', color: '#9F7AFF', sub: 'co-op movies, a scene at a time' },
  { id: 'team', name: 'TEAM AGAINST TEAM', short: 'TEAMS', color: '#3FA0FF' },
  { id: 'talk', name: 'TALK AND BLUFF', short: 'TALK', color: '#FFD23A' },
];

export const KIND = {
  bluelights: 'all', will: 'all', alley: 'all', bear: 'all', fishing: 'all', queso: 'all', strungout: 'all', liquid: 'all', pixel: 'all', barfight: 'all',
  bodycam: 'all', mower: 'all', chasecam: 'all', elevator: 'all', minigolf: 'all', parachute: 'all', shapeup: 'all', badtrip: 'all', zombieprom: 'all',
  sobriety: 'one', gorilla: 'one', prophunt: 'one', buzzkill: 'one', abduction: 'one', godseye: 'one', mech: 'one', snowglobe: 'one', dronestrike: 'one',
  orbit: 'one', kaiju: 'one', babysitter: 'one', nobody: 'one',
  redone: 'crew', blackfriday: 'crew', robot: 'crew', pallbearers: 'crew', trench: 'crew', surgeon: 'crew', wedding: 'crew', basement: 'crew', nightshift: 'crew', hostage: 'crew',
  highjack: 'movie', heist: 'movie', sub: 'movie', moonheist: 'movie', grampa: 'movie', trainjob: 'movie',
  van: 'team', battle: 'team',
  narc: 'talk', russian: 'talk', standoff: 'talk',
};

// About how many minutes a game runs at its normal length (six bots played every game through on Dec 21; where bots end a
// game far sooner than friends would, the figure is what its clock allows).
export const MINS = {
  bluelights: 4, will: 2, redone: 3, alley: 3, bear: 2.5, fishing: 1.5, blackfriday: 4, queso: 1.5, sobriety: 2, van: 3.5, robot: 2, pallbearers: 3,
  highjack: 4, narc: 4, strungout: 3, russian: 2.5, gorilla: 4.5, battle: 2.5, prophunt: 5, liquid: 3, trench: 2.5, pixel: 2.5, buzzkill: 2.5, heist: 5,
  abduction: 2.5, surgeon: 2, wedding: 3, godseye: 4, mech: 2, barfight: 2.5, basement: 4, nightshift: 5, sub: 4.5, moonheist: 7, grampa: 3, trainjob: 4.5,
  snowglobe: 3, bodycam: 3, mower: 1.5, dronestrike: 4.5, chasecam: 3, hostage: 3, orbit: 3.5, elevator: 2, minigolf: 1.5, parachute: 2.5, shapeup: 2,
  badtrip: 3, standoff: 2, kaiju: 4, zombieprom: 3.5, babysitter: 3.5, nobody: 4,
};

export const QUICK = 2.5; // a game this many minutes or less is a quick one
export const LENGTHS = ['normal', 'short', 'long']; // the order a tap goes round
export const LENGTH_NAME = { normal: 'NORMAL', short: 'SHORT', long: 'LONG' };
const K = { normal: 1, short: 0.65, long: 1.5 }; // roughly what SHORT and LONG do to the minutes

export const LEN = {
  bluelights: { short: { runs: 2 }, long: { runs: 5 } },
  will: { short: { willrounds: 2 }, long: { willrounds: 4 } },
  redone: { short: { bombs: 2 }, long: { bombs: 5 } },
  alley: { short: { wins: 2 }, long: { wins: 4 } },
  bear: { short: { rounds: 2 }, long: { rounds: 5 } },
  fishing: { short: { casts: 2, dfchase: 35 }, long: { casts: 4, dfchase: 70 } },
  blackfriday: { short: { close: 150, cap: 200 }, long: { close: 360, cap: 450 } },
  queso: { short: { climbs: 1 }, long: { climbs: 3 } },
  sobriety: { short: { sobstops: 2 }, long: { sobstops: 5 } },
  van: { short: { vanlegs: 2 }, long: { vanlen: 1.4 } },
  robot: { short: { jobt: 60 }, long: { jobt: 130 } },
  pallbearers: { short: { hill: 100, clock: 170 }, long: { hill: 200, clock: 330 } },
  highjack: { short: { hjlen: 0.65 }, long: { hjlen: 1.4 } },
  narc: { short: { narct: 200 }, long: { narct: 420 } },
  strungout: { short: { sslegs: 2 }, long: { sslen: 1.4 } },
  gorilla: { short: { apet: n => n <= 3 ? 40 : n <= 5 ? 34 : 28 }, long: { apet: n => n <= 3 ? 85 : n <= 5 ? 70 : 56 } },
  battle: { short: { btt: 160 }, long: { btt: 330 } },
  prophunt: { short: { phhide: 20, phhunt: 22 }, long: { phhide: 35, phhunt: 40 } },
  liquid: { short: { liqlen: 1600, liqtime: 230 }, long: { liqlen: 3400, liqtime: 460 } },
  pixel: { short: { pxt: 160 }, long: { pxt: 330 } },
  buzzkill: { short: { bzr: 2, bzt: 60 }, long: { bzr: 5, bzt: 90 } },
  heist: { short: { hslen: 0.65 }, long: { hslen: 1.4 } },
  abduction: { short: { abr: 2, abt: 45 }, long: { abr: 5, abt: 75 } },
  surgeon: { short: { surcases: 2 } },
  wedding: { short: { wclen: 120 }, long: { wclen: 260 } },
  godseye: { short: { ger: 2, get: 60 }, long: { ger: 5, get: 90 } },
  mech: { short: { smt: 160 }, long: { smt: 330 } },
  barfight: { short: { bfrounds: 2 }, long: { bfrounds: 5 } },
  basement: { short: { bnights: 2 }, long: { bnights: 4 } },
  nightshift: { short: { nslen: 200 }, long: { nslen: 420 } },
  sub: { short: { sblen: 0.65 }, long: { sblen: 1.4 } },
  moonheist: { short: { mhlen: 0.65 }, long: { mhlen: 1.4 } },
  grampa: { short: { grlen: 0.65 }, long: { grlen: 1.4 } },
  trainjob: { short: { tjlen: 0.65 }, long: { tjlen: 1.4 } },
  snowglobe: { short: { sgr: 2 }, long: { sgr: 5 } },
  bodycam: { short: { bct: 120 }, long: { bct: 260 } },
  mower: { short: { mwt: 60 }, long: { mwt: 140 } },
  dronestrike: { short: { dsr: 2, dst: 45 }, long: { dsr: 6, dst: 75 } },
  chasecam: { short: { ccscenes: 2 }, long: { cclen: 520 } },
  hostage: { short: { hgt: 130 }, long: { hgt: 260 } },
  orbit: { short: { orr: 2 }, long: { orr: 5 } },
  elevator: { short: { elraces: 2 }, long: { elraces: 4 } },
  minigolf: { short: { mgholes: 2 } },
  parachute: { short: { lpj: 2 }, long: { lpj: 5 } },
  shapeup: { short: { surounds: 2 }, long: { surounds: 4 } },
  badtrip: { short: { bttrips: 3 }, long: { bttrips: 7 } },
  kaiju: { short: { kjr: 2 }, long: { kjr: 5 } },
  zombieprom: { short: { zpr: 2 }, long: { zpr: 4 } },
  babysitter: { short: { bsr: 2 }, long: { bsr: 5 } },
  nobody: { short: { nbt: 170 }, long: { nbt: 330 } },
};

// the value a game's switch takes at this length, or undefined when the length leaves it alone
export function lenOpt(id, length, k, n) {
  const t = LEN[id] && LEN[id][length]; if (!t || !Object.prototype.hasOwnProperty.call(t, k)) return undefined;
  const v = typeof t[k] === 'function' ? t[k](n) : t[k]; return typeof v === 'number' && isFinite(v) ? v : undefined;
}
export const hasLength = (id, length) => length === 'normal' || !!(LEN[id] && LEN[id][length]);
export const minsOf = (id, length = 'normal') => { const m = MINS[id] || 3; return hasLength(id, length) ? Math.max(1, Math.round(m * K[length] * 2) / 2) : m; };
export const isQuick = (id, length = 'normal') => minsOf(id, length) <= QUICK;
// a game still going at four times its minutes, and never sooner than fifteen, has run far past its time: the TV stops it
// (src/game.js). The longest a game took in the soak test, with a player who never pressed anything, was under three times.
export const capOf = (id, length = 'normal') => Math.max(15, 4 * minsOf(id, length));

// the games in menu order: by kind, then in catalog order within a kind
export function byKind(games) {
  const at = id => KINDS.findIndex(k => k.id === KIND[id]);
  return games.map((g, i) => [g, i]).sort((a, b) => (at(a[0].id) - at(b[0].id)) || (a[1] - b[1])).map(x => x[0]);
}
