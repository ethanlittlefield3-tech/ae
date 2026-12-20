// ---------- is the TV's picture showing? ----------
// A hidden page says so itself. A window that is covered or minimised may not: it just gets no frames while its clock
// goes on. A busy page gets no frames either (a game being built, a slow machine), but its clock stands still with it.
// So what counts is time the clock ticked by without a frame, and one tick counts EAR ms at most, however long ago the
// one before it was: the same rule as a phone gone quiet (kit/couch.js). It used to be "three seconds since the last
// frame, and two ticks": a two second hitch followed by one late frame was taken for a covered window, the game was
// held for half a second and a button pressed in that half second was lost.
export const DARK_MS = 3000, EAR = 250;
export function createSight() {
  let gone = 0, at = -1, seen = -1;
  return {
    // One tick of the clock. frames: how many frames have been drawn so far. Answers whether none came since the last tick.
    tick(frames, now) {
      const gap = at < 0 ? 0 : Math.max(0, now - at); at = now;
      if (frames !== seen) { seen = frames; gone = 0; return false; }
      gone += Math.min(EAR, gap); return true;
    },
    reset() { gone = 0; },
    get dark() { return gone >= DARK_MS; },
    get gone() { return gone; },
  };
}
