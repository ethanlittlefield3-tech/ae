// ---------- CUT THE RED ONE: the bomb and its torn-up manual. Pure rules, no browser. ----------
// A bomb has wires and four things anyone can read off the TV: a serial, a light, batteries and a sticker.
// The manual is torn into scraps, one or two per reader. Each scrap is one of:
//   rule     "IF <something about the bomb>, cut <a wire>."
//   pointer  "IF <something about the bomb>, do what the STAR scrap says."
//   marked   "STAR SCRAP: cut <a wire>."        (worth nothing unless a true pointer names it)
// Exactly ONE chain is true and it names the safe wire. Every other scrap is a liar or a dead end.
import { pick, shuffle } from '../rng.js';

export const COLORS = [
  { id: 'red', name: 'RED', hex: '#E8342A' }, { id: 'blue', name: 'BLUE', hex: '#2F8BFF' }, { id: 'yellow', name: 'YELLOW', hex: '#FFD23A' },
  { id: 'green', name: 'GREEN', hex: '#3FCB5B' }, { id: 'white', name: 'WHITE', hex: '#F1F1EC' }, { id: 'pink', name: 'PINK', hex: '#FF6FB5' },
];
export const LIGHTS = ['RED', 'GREEN', 'BLUE', 'YELLOW'];
export const STICKERS = ['SKULL', 'DUCK', 'STAR', 'HEART'];
export const MARKS = ['STAR', 'MOON', 'ANCHOR', 'CROWN'];
const NAME = Object.fromEntries(COLORS.map(c => [c.id, c.name]));
const LETTERS = 'ACDEFGHJKLMNPRTUVWXY'; // (none that reads as a number, or as another letter, from the couch: no B, I, O, Q, S or Z)

export function makeBomb(nWires, rnd = Math.random) {
  // at least three colours, and one colour short of a full set, so most bombs have two wires alike ("the first RED wire")
  const pal = shuffle(COLORS.map(c => c.id), rnd).slice(0, Math.max(3, nWires - 1 - Math.floor(rnd() * 2)));
  const extra = Array.from({ length: Math.max(0, nWires - pal.length) }, (_, i) => pal[(i + Math.floor(rnd() * pal.length)) % pal.length]);
  const wires = shuffle([...pal.slice(0, nWires), ...extra], rnd);
  const serial = pick(LETTERS, rnd) + Math.floor(rnd() * 10) + pick(LETTERS, rnd) + Math.floor(rnd() * 10);
  return { wires, serial, light: pick(LIGHTS, rnd), batteries: 1 + Math.floor(rnd() * 3), sticker: pick(STICKERS, rnd) };
}

// ----- the clocks -----
// shift: seconds from a new manual to the next tunnel. A manual has to live longer than it takes to read, or no cut is ever made:
// a room of friends needs 15 to 25 seconds, the third bomb's long scraps the most (it had 16 once, and hardly anybody could win it).
export const PLAN = [{ wires: 4, cuts: 1, secs: 60, level: 0, shift: 28 }, { wires: 5, cuts: 2, secs: 90, level: 1, shift: 28 }, { wires: 6, cuts: 3, secs: 125, level: 2, shift: 28 }];
export const HAND = 7; // seconds more for every scrap past the first in the fullest hand: a small room reads them one after the other
export const LAST = 20; // no tunnel starts its run-up with less than this on the clock: a new manual with a few seconds left could not be read
export const scrapsFor = (plan, readers) => Math.max(plan.level >= 1 ? 4 : 3, Math.min(6, readers));
export const longest = (plan, readers) => Math.ceil(scrapsFor(plan, readers) / Math.max(1, readers)); // the most scraps anybody holds
export const shiftOf = (plan, hand) => plan.shift + HAND * (hand - 1);
export const secsOf = (plan, hand) => plan.secs + HAND * (hand - 1) * plan.cuts;

// ----- things a scrap can ask about the bomb. live: the wires still in one piece, left to right -----
export function evalCond(c, bomb, live) {
  const view = live.map(i => bomb.wires[i]), last = +bomb.serial[bomb.serial.length - 1], count = col => view.filter(w => w === col).length;
  switch (c.k) {
    case 'serialOdd': return last % 2 === 1;
    case 'serialEven': return last % 2 === 0;
    case 'serialHas': return bomb.serial.includes(c.ch);
    case 'light': return bomb.light === c.v;
    case 'lightNot': return bomb.light !== c.v;
    case 'batt': return bomb.batteries === c.n;
    case 'battMore': return bomb.batteries > c.n;
    case 'sticker': return bomb.sticker === c.v;
    case 'count': return count(c.c) === c.n;
    case 'first': return view[0] === c.c;
    case 'last': return view[view.length - 1] === c.c;
    case 'and': return evalCond(c.a, bomb, live) && evalCond(c.b, bomb, live);
    default: return false;
  }
}
export function condText(c) {
  switch (c.k) {
    case 'serialOdd': return 'the serial ends in an ODD number';
    case 'serialEven': return 'the serial ends in an EVEN number';
    case 'serialHas': return `the serial has the letter ${c.ch} in it`;
    case 'light': return `the light is ${c.v}`;
    case 'lightNot': return `the light is NOT ${c.v}`;
    case 'batt': return c.n === 1 ? 'there is exactly 1 battery' : `there are exactly ${c.n} batteries`;
    case 'battMore': return c.n === 1 ? 'there is more than 1 battery' : `there are more than ${c.n} batteries`;
    case 'sticker': return `the sticker is a ${c.v}`;
    case 'count': return c.n === 0 ? `there is NO ${NAME[c.c]} wire` : c.n === 1 ? `there is exactly 1 ${NAME[c.c]} wire` : `there are exactly ${c.n} ${NAME[c.c]} wires`;
    case 'first': return `the first wire is ${NAME[c.c]}`;
    case 'last': return `the last wire is ${NAME[c.c]}`;
    case 'and': return `${condText(c.a)} AND ${condText(c.b)}`;
    default: return '';
  }
}
function allConds(bomb, live) {
  const out = [{ k: 'serialOdd' }, { k: 'serialEven' }];
  for (const ch of new Set([...bomb.serial.replace(/[0-9]/g, ''), pick(LETTERS, () => (bomb.batteries * 7 + live.length) / 31 % 1)])) out.push({ k: 'serialHas', ch });
  for (const v of LIGHTS) out.push({ k: 'light', v }, { k: 'lightNot', v });
  for (const n of [1, 2, 3]) out.push({ k: 'batt', n }); for (const n of [1, 2]) out.push({ k: 'battMore', n });
  for (const v of STICKERS) out.push({ k: 'sticker', v });
  for (const c of COLORS) { for (const n of [0, 1, 2]) out.push({ k: 'count', c: c.id, n }); out.push({ k: 'first', c: c.id }, { k: 'last', c: c.id }); }
  return out;
}
const topic = c => c.k === 'and' ? 'and' : c.k.startsWith('serial') ? 'serial' : c.k.startsWith('light') ? 'light' : c.k.startsWith('batt') ? 'batt' : c.k === 'sticker' ? 'sticker' : 'wires';

// ----- ways to name a wire. view: the colours of the wires still in one piece. Answers its place in view, or -1 -----
export function resolve(t, view) {
  const n = view.length, where = col => view.map((w, i) => w === col ? i : -1).filter(i => i >= 0);
  switch (t.k) {
    case 'nth': return t.n >= 1 && t.n <= n ? (t.from === 'right' ? n - t.n : t.n - 1) : -1;
    case 'only': { const w = where(t.c); return w.length === 1 ? w[0] : -1; }
    case 'firstOf': { const w = where(t.c); return w.length >= 2 ? w[0] : -1; }
    case 'lastOf': { const w = where(t.c); return w.length >= 2 ? w[w.length - 1] : -1; }
    case 'rightOf': { const w = where(t.c); return w.length === 1 && w[0] + 1 < n ? w[0] + 1 : -1; }
    case 'leftOf': { const w = where(t.c); return w.length === 1 && w[0] - 1 >= 0 ? w[0] - 1 : -1; }
    case 'middle': return n % 2 === 1 ? (n - 1) / 2 : -1;
    default: return -1;
  }
}
const ORD = ['', '1st', '2nd', '3rd', '4th', '5th', '6th'];
export function targetText(t) {
  switch (t.k) {
    case 'nth': return t.n === 1 ? (t.from === 'right' ? 'the LAST wire' : 'the FIRST wire') : `the ${ORD[t.n]} wire from the ${t.from === 'right' ? 'RIGHT' : 'LEFT'}`;
    case 'only': return `the ${NAME[t.c]} wire`;
    case 'firstOf': return `the FIRST ${NAME[t.c]} wire`;
    case 'lastOf': return `the LAST ${NAME[t.c]} wire`;
    case 'rightOf': return `the wire just RIGHT of the ${NAME[t.c]} one`;
    case 'leftOf': return `the wire just LEFT of the ${NAME[t.c]} one`;
    case 'middle': return 'the MIDDLE wire';
    default: return '';
  }
}
// every way of naming the wire at place i
function describe(view, i) {
  const out = [], n = view.length;
  for (const from of ['left', 'right']) for (let k = 1; k <= n; k++) out.push({ k: 'nth', n: k, from });
  for (const c of new Set(view)) for (const k of ['only', 'firstOf', 'lastOf', 'rightOf', 'leftOf']) out.push({ k, c });
  out.push({ k: 'middle' });
  return out.filter(t => resolve(t, view) === i);
}

export function scrapText(s) {
  if (s.kind === 'marked') return `${s.mark} SCRAP: cut ${targetText(s.target)}.`;
  if (s.kind === 'pointer') return `IF ${condText(s.cond)}, do what the ${s.mark} SCRAP says.`;
  return `IF ${condText(s.cond)}, cut ${targetText(s.target)}.`;
}

// one stage: which wire is safe now, and the scraps that say so. level 0: plain rules. 1+: the true rule is split in two.
export function makeStage(bomb, live, { scraps = 3, level = 0, rnd = Math.random } = {}) {
  const view = live.map(i => bomb.wires[i]), safeAt = Math.floor(rnd() * view.length), safe = live[safeAt];
  const conds = shuffle(allConds(bomb, live), rnd), yes = conds.filter(c => evalCond(c, bomb, live)), no = conds.filter(c => !evalCond(c, bomb, live));
  // a liar that sounds right: one half true, one half false
  const halfTrue = () => { const a = pick(yes, rnd), b = no.find(c => topic(c) !== topic(a)) || no[0]; return rnd() < 0.5 ? { k: 'and', a, b } : { k: 'and', a: b, b: a }; };
  const used = new Set();
  const liar = () => {
    if (level >= 1 && rnd() < 0.35 + level * 0.15) return halfTrue();
    const c = no.find(c => !used.has(topic(c))) || no.find(c => !used.has(JSON.stringify(c))) || no[0]; used.add(topic(c)); used.add(JSON.stringify(c)); return c;
  };
  const truth = () => { if (level >= 2 && yes.length > 1 && rnd() < 0.5) { const a = pick(yes, rnd), b = yes.find(c => topic(c) !== topic(a)); if (b) return { k: 'and', a, b }; } return pick(yes, rnd); };
  const wrongWire = () => { const others = view.map((_, i) => i).filter(i => i !== safeAt); return pick(describe(view, others.length ? pick(others, rnd) : safeAt), rnd); };
  const rightWire = () => pick(describe(view, safeAt), rnd);
  const out = [];
  if (level >= 1 && scraps >= 4) {
    const marks = shuffle(MARKS, rnd);
    out.push({ kind: 'pointer', cond: truth(), mark: marks[0] }, { kind: 'marked', mark: marks[0], target: rightWire() }, { kind: 'marked', mark: marks[1], target: wrongWire() });
    if (scraps >= 5) out.push({ kind: 'pointer', cond: liar(), mark: marks[1] });
  } else out.push({ kind: 'rule', cond: truth(), target: rightWire() });
  while (out.length < scraps) out.push({ kind: 'rule', cond: liar(), target: wrongWire() });
  const list = shuffle(out, rnd); list.forEach((s, i) => { s.n = i + 1; s.text = scrapText(s); });
  return { safe, scraps: list };
}
// what the scraps name, worked out the way the readers have to: every wire a true chain points at
export function solve(stage, bomb, live) {
  const view = live.map(i => bomb.wires[i]), named = new Set();
  for (const s of stage.scraps) {
    if (s.kind === 'marked' || !evalCond(s.cond, bomb, live)) continue;
    const t = s.kind === 'rule' ? s.target : (stage.scraps.find(m => m.kind === 'marked' && m.mark === s.mark) || {}).target;
    const at = t ? resolve(t, view) : -1; if (at >= 0) named.add(live[at]);
  }
  return [...named];
}
// the scraps that told the truth: the true rule, or the true pointer and the scrap it sends you to (shown on the TV after a BANG)
export function trueScraps(stage, bomb, live) {
  const s = stage.scraps.find(s => s.kind !== 'marked' && evalCond(s.cond, bomb, live)); if (!s) return [];
  return s.kind === 'rule' ? [s] : [s, stage.scraps.find(m => m.kind === 'marked' && m.mark === s.mark)].filter(Boolean);
}
// hand the scraps round: every reader gets one before anyone gets two
export function deal(scraps, readers, rnd = Math.random) {
  const hands = Array.from({ length: readers }, () => []); if (!readers) return hands;
  shuffle(scraps, rnd).forEach((s, i) => hands[i % readers].push(s));
  return hands;
}
// the train's tunnels: the wires still in one piece take new colours (at least three colours, and at least two wires change).
// Cut wires keep theirs. Answers a new wires array; the bomb itself is left alone.
export function recolor(bomb, live, rnd = Math.random) {
  const old = live.map(i => bomb.wires[i]), n = live.length;
  for (let tries = 0; tries < 40; tries++) {
    const pal = shuffle(COLORS.map(c => c.id), rnd).slice(0, Math.min(n, Math.max(3, n - 1 - Math.floor(rnd() * 2))));
    const now = shuffle([...pal, ...Array.from({ length: Math.max(0, n - pal.length) }, () => pick(pal, rnd))], rnd).slice(0, n);
    if (now.filter((c, k) => c !== old[k]).length >= Math.min(2, n) && (n < 3 || new Set(now).size >= 3)) { const w = bomb.wires.slice(); live.forEach((i, k) => { w[i] = now[k]; }); return w; }
  }
  const w = bomb.wires.slice(); live.forEach((i, k) => { w[i] = old[(k + 1) % n]; }); return w;
}
