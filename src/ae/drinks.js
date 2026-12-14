// ---------- the drinks card: who drinks, who hands sips out, and who picks next. No browser needed. ----------
// A game ends with results: [{ id, take, give, note }]. take: sips you drink. give: sips you hand to friends.
//   const rows = openCard(results, ids);  give(rows, from, to);  finish(rows);  totals(rows)
export function openCard(results, ids) {
  const by = new Map(ids.map(id => [id, { id, take: 0, give: 0, left: 0, got: 0, note: '' }]));
  for (const r of results || []) {
    const row = by.get(r.id); if (!row) continue;
    row.take += Math.max(0, r.take | 0); row.give += Math.max(0, r.give | 0); row.left = row.give;
    if (r.note) row.note = row.note ? row.note + ' · ' + r.note : r.note;
  }
  return [...by.values()];
}
// one sip from `from` to `to`. Nobody hands a sip to themselves.
export function give(rows, from, to) {
  const a = rows.find(r => r.id === from), b = rows.find(r => r.id === to);
  if (!a || !b || a === b || a.left <= 0) return false;
  a.left--; b.got++; return true;
}
// time is up: whatever is left goes to friends at random (to nobody, when there are no friends)
export function finish(rows, rnd = Math.random) {
  for (const a of rows) {
    const others = rows.filter(r => r !== a);
    while (a.left > 0 && others.length) { others[Math.floor(rnd() * others.length)].got++; a.left--; }
    a.left = 0;
  }
  return rows;
}
export const totals = rows => rows.map(r => ({ id: r.id, sips: r.take + r.got }));
// the biggest drinker so far picks the next game. A tie, or a dry table, goes to the earliest seat.
export function nextPicker(seats) {
  let best = null;
  for (const s of seats) if (!best || s.sips > best.sips || (s.sips === best.sips && s.idx < best.idx)) best = s;
  return best ? best.uid : null;
}
