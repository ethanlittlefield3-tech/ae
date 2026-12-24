// ---------- BAD TRIP: the hallway, the lies the TV tells about it, and the score of each trip ----------
// No three.js and no clock here, so tests/logic.test.mjs can hold the rules without a browser.
//
// The hallway is COLS tiles wide and NZ rows long; row 0 is where the crew starts, the last row is the EXIT row.
// After two rows of start floor come ROOMS rooms of ROOM rows each, and every room ends in a DOOR ROW: a wall with
// three doors in it, of which one is real and two are painted on. The last door row's real door is the exit.
// The truth (T) is what the sitter's phone shows. The lie (L) is what the TV shows the crew: holes drawn as floor,
// floor drawn as holes, pillars that are not there, the real door bricked up.
export const COLS = 7, ROOM = 3, ROOMS = 3, START = 2, NZ = START + ROOMS * (ROOM + 1);
export const F = 0, H = 1, W = 2, D = 3, P = 4, X = 5; // floor, hole, wall, door (open), painted door (solid), exit (open)
export const solidT = t => t === W || t === P;
export const doorRow = r => r >= START && (r - START) % (ROOM + 1) === ROOM;
export const roomOf = r => r < START ? -1 : Math.floor((r - START) / (ROOM + 1));

// every square past the start has a name, C4: a letter for its column (A on the left) and a number that grows toward the
// exit. It is painted on the floor, printed on the TV's map and on the sitter's, so "go to C4" means one thing to everybody.
export const LETTERS = 'ABCDEFG';
export const squareName = (r, c) => r < START || r >= NZ || c < 0 || c >= COLS ? '' : LETTERS[c] + (r - START + 1);

const pick = (a, rnd) => a[Math.floor(rnd() * a.length)];

// the real door of a door row
export const realDoor = (T, r) => T[r].findIndex(t => t === D || t === X);

// can the crew get from the entry of a room to its real door, walking only on floor?
function roomPath(T, k) {
  const r0 = START + k * (ROOM + 1), rd = r0 + ROOM, seen = new Set(), q = [];
  const entry = k === 0 ? [...Array(COLS).keys()] : [realDoor(T, r0 - 1)];
  for (const c of entry) if (T[r0][c] === F) { q.push([r0, c]); seen.add(r0 * 9 + c); }
  const goal = realDoor(T, rd);
  while (q.length) {
    const [r, c] = q.shift();
    if (r === rd - 1 && c === goal) return true;
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const rr = r + dr, cc = c + dc; if (rr < r0 || rr >= rd || cc < 0 || cc >= COLS || seen.has(rr * 9 + cc) || T[rr][cc] !== F) continue;
      seen.add(rr * 9 + cc); q.push([rr, cc]);
    }
  }
  return false;
}

// the truth for one trip (trip 0, 1, 2, ...: later trips have more holes)
export function makeHall(rnd, trip = 0) {
  const T = Array.from({ length: NZ }, () => Array(COLS).fill(F));
  for (let k = 0; k < ROOMS; k++) {
    const r0 = START + k * (ROOM + 1), rd = r0 + ROOM, last = k === ROOMS - 1;
    // the door row: three doors, left, middle and right, one of them real
    const cols = [pick([0, 1], rnd), pick([2, 3, 4], rnd), pick([5, 6], rnd)], real = pick(cols, rnd);
    for (let c = 0; c < COLS; c++) T[rd][c] = !cols.includes(c) ? W : c === real ? (last ? X : D) : P;
    const holes = 3 + Math.min(2, k) + (trip >= 2 ? 1 : 0), pillars = k === 0 ? 1 : 2;
    const entry = k === 0 ? -1 : realDoor(T, r0 - 1);
    for (let tries = 0; ; tries++) {
      for (let r = r0; r < rd; r++) T[r].fill(F);
      const cells = []; for (let r = r0; r < rd; r++) for (let c = 0; c < COLS; c++) if (!(r === r0 && c === entry) && !(r === rd - 1 && c === real)) cells.push([r, c]);
      for (let i = cells.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [cells[i], cells[j]] = [cells[j], cells[i]]; }
      const nh = tries > 40 ? 2 : holes;
      cells.slice(0, nh).forEach(([r, c]) => { T[r][c] = H; });
      cells.slice(nh, nh + pillars).forEach(([r, c]) => { T[r][c] = W; });
      if (roomPath(T, k)) break;
    }
  }
  return T;
}

// the lie: a fresh one every time the walls move. Stronger on later trips. Never the same as the truth.
export function makeLie(T, rnd, trip = 0) {
  const pHide = Math.min(0.85, 0.55 + trip * 0.08), pFake = 0.13, pPillar = 0.5, pBrick = 0.65;
  for (let tries = 0; tries < 20; tries++) {
    let lies = 0;
    const L = T.map((row, r) => row.map(t => {
      let s = t;
      if (doorRow(r)) { s = t === P ? (r === NZ - 1 ? X : D) : (t === D || t === X) && rnd() < pBrick ? W : t; }
      else if (t === H) s = rnd() < pHide ? F : H;
      else if (t === W) s = rnd() < pPillar ? F : W;
      else if (t === F && r >= START) s = rnd() < pFake ? H : F;
      if (s !== (t === P ? W : t)) lies++;
      return s;
    }));
    if (lies >= 4) return L;
  }
  return T.map(row => row.map(t => t === H ? F : t === P ? D : t));
}

// what the truth looks like when it is drawn: a painted door is a wall
export const truthView = T => T.map(row => row.map(t => t === P ? W : t));

// the sitter's phone: the truth as a map, the exit at the top (forward is up, as on the TV), a letter a square
export const mapRows = T => { const out = []; for (let r = NZ - 1; r >= START - 1; r--) out.push(T[r].map(t => t === H ? 'o' : t === W || t === P ? '#' : t === D ? 'D' : t === X ? 'X' : '.').join('')); return out; };
// the same in one line of signs a square, for the TV's own keyboard seat, which has no picture to draw on
export const EMOJI = { [F]: '⬜', [H]: '⬛', [W]: '🧱', [D]: '🚪', [P]: '🧱', [X]: '🏁' };
export const phoneMap = T => { const out = []; for (let r = NZ - 1; r >= START; r--) out.push(T[r].map(t => EMOJI[t]).join('')); return out.join('\n'); };

// one trip's score. A crew of one has no worst friend: they drink for not getting out, never for being alone. crew: [{ id, out, outT, best, falls, on }], sitter: { id, onFrac } or null.
// Out first beats out later; then the furthest row; then fewest falls. The worst friend of the trip drinks 1, and
// everyone who never got out drinks 1. Out is 3 points, the first out 2 more, the second 1 more. The sitter gets a
// point for every friend out, hands out 1 when the whole crew got out and drinks 1 when nobody did. A sitter whose
// phone was gone for most of the trip gets no points and hands out nothing: they did not talk anyone out.
export function scoreTrip(crew, sitter) {
  const rank = [...crew].sort((a, b) => (b.out - a.out) || (a.out ? a.outT - b.outT : (b.best - a.best) || (a.falls - b.falls)));
  const res = new Map(crew.map(c => [c.id, { take: 0, give: 0, pts: 0, worst: false }]));
  const outs = rank.filter(c => c.out);
  outs.forEach((c, i) => { res.get(c.id).pts = 3 + (i === 0 ? 2 : i === 1 ? 1 : 0); });
  for (const c of crew) if (!c.out) res.get(c.id).take += 1;
  if (rank.length > 1) { const w = rank[rank.length - 1]; res.get(w.id).take += 1; res.get(w.id).worst = true; }
  if (sitter) {
    const s = { take: 0, give: 0, pts: 0, worst: false }, here = sitter.onFrac >= 0.5;
    if (here) { s.pts = outs.length; if (crew.length && outs.length === crew.length) s.give = 1; }
    if (crew.length && outs.length === 0) s.take = 1;
    res.set(sitter.id, s);
  }
  return { rank: rank.map(c => c.id), res };
}
