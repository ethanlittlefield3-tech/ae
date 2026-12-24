// ---------- LAST PARACHUTE: the rules that need no picture (tested in tests/logic.test.mjs) ----------
export const TOP = 12000, PULL = 1000; // feet: the jump starts at TOP, whoever wears the chute at PULL lands

// the altimeter: TOP feet when the jump starts, PULL feet when its time is up, a straight line between
export const altAt = (t, len) => Math.max(PULL, TOP - (TOP - PULL) * Math.max(0, t) / Math.max(1, len));

// 12,000 FT, 9,850 FT ...: the altimeter's words, rounded down to 50 feet
export const feet = a => `${(Math.floor(Math.max(0, a) / 50) * 50).toLocaleString('en-US')} FT`;

// can a grab take the chute? the grabber must be close, not stunned, and the wearer's short grace must be over
export const canSteal = (d, reach, graceLeft, stun) => d <= reach && graceLeft <= 0 && stun <= 0;

// GRAB's aim, as a direction one long: the stick's (at rest: the way the flyer faces, h), bent onto the chute when it is in
// range and roughly that way, and straight onto it when the stick is at rest. (tx, tz) is the way to the chute, or null: out of sight.
export const LUNGE = 6.4;
export function aimGrab(ix, iz, h, to) {
  const l = Math.hypot(ix, iz), rest = l < 0.2, dx = rest ? -Math.sin(h) : ix / l, dz = rest ? -Math.cos(h) : iz / l;
  if (!to) return [dx, dz];
  const d = Math.hypot(to[0], to[1]); if (d > LUNGE || d < 1e-4) return [dx, dz];
  return rest || (dx * to[0] + dz * to[1]) / d > 0.5 ? [to[0] / d, to[1] / d] : [dx, dz];
}

// under 3,000 feet everything goes faster: how long GRAB takes to come back, how long a new wearer is safe, and KICK's wait
export const LOW = 3000;
export const pace = alt => alt <= LOW ? { grab: 0.6, grace: 0.8, kick: 2.2 } : { grab: 1.0, grace: 1.5, kick: 3.2 };

// a jump's end: the wearer lands (index), or nobody does (-1). Answers each friend's sips for that jump.
export const jumpSips = (n, lander) => Array.from({ length: n }, (_, i) => i === lander ? 0 : 1);

// the night's drinks: a sip for every jump you did not land, 2 to hand out for every landing.
// The winner has the most landings; a tie goes to the longest time wearing the chute. Nobody landed: nobody wins.
export function tally(F) {
  const most = Math.max(0, ...F.map(f => f.landed));
  const top = most ? F.filter(f => f.landed === most) : [];
  const held = Math.max(0, ...top.map(f => f.held)), win = top.filter(f => f.held >= held - 0.05);
  return F.map(f => ({
    id: f.id, take: f.missed, give: 2 * f.landed, win: win.includes(f),
    note: [f.landed ? `landed ${f.landed}×` : '', f.steals ? `ripped it off ${f.steals}×` : '', f.birds ? `hit ${f.birds} bird${f.birds === 1 ? '' : 's'}` : ''].filter(Boolean).join(' · ') || 'fell the whole way',
  }));
}
