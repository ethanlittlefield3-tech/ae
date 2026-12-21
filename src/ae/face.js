// ---------- a face drawn on a phone ----------
// The phone sends the strokes of a marker on a square as a short string, and the TV checks it before it draws anything:
// a face is something any phone in the room can send. A stroke is one letter for its ink, then two letters for each
// point (x and y on a 64 x 64 grid, in url-safe base 64); strokes are joined with dots. The TV draws them on a paper
// plate (the "Your drawing" head in chars.js); the phone keeps the string with the rest of its body.
export const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
export const INKS = { k: '#17120f', r: '#e0303a', b: '#2a66e0', w: '#ffffff' };
export const GRID = 64, FACE_MAX = 3000, STROKES_MAX = 80;
const IN = new Set(ABC), INK = 'krbw';

// the string if it is a drawing, '' if it is anything else
export function cleanFace(s) {
  if (typeof s !== 'string' || !s || s.length > FACE_MAX) return '';
  const st = s.split('.'); if (st.length > STROKES_MAX) return '';
  for (const k of st) {
    if (k.length < 3 || k.length % 2 !== 1 || !INK.includes(k[0])) return '';
    for (let i = 1; i < k.length; i++) if (!IN.has(k[i])) return '';
  }
  return s;
}
// [{ ink, pts: [[x, y], ...] }] -> the string (points rounded onto the grid; empty strokes and unknown inks dropped)
export function encodeFace(strokes) {
  const q = v => ABC[Math.max(0, Math.min(GRID - 1, Math.round(+v || 0)))], out = []; let n = -1;
  for (const s of strokes || []) {
    if (!s || typeof s.ink !== 'string' || s.ink.length !== 1 || !INK.includes(s.ink) || !s.pts || !s.pts.length) continue;
    const k = s.ink + s.pts.map(p => q(p[0]) + q(p[1])).join('');
    if (out.length >= STROKES_MAX || n + 1 + k.length > FACE_MAX) break; // full: what is drawn after that is not sent
    out.push(k); n += 1 + k.length;
  }
  return out.join('.');
}
export function decodeFace(s) {
  if (!cleanFace(s)) return [];
  return s.split('.').map(k => { const pts = []; for (let i = 1; i < k.length; i += 2) pts.push([ABC.indexOf(k[i]), ABC.indexOf(k[i + 1])]); return { ink: k[0], pts }; });
}
// draw a face on a 2D canvas of size x size (the marker is a twentieth of the square wide; a single point is a dot)
export function drawFace(x, s, size, strokes = decodeFace(s)) {
  const k = size / (GRID - 1); x.lineCap = 'round'; x.lineJoin = 'round'; x.lineWidth = size * 0.05;
  for (const st of strokes) {
    x.strokeStyle = x.fillStyle = INKS[st.ink] || INKS.k; const p = st.pts;
    if (p.length === 1) { x.beginPath(); x.arc(p[0][0] * k, p[0][1] * k, x.lineWidth / 2, 0, Math.PI * 2); x.fill(); continue; }
    x.beginPath(); x.moveTo(p[0][0] * k, p[0][1] * k); for (let i = 1; i < p.length; i++) x.lineTo(p[i][0] * k, p[i][1] * k); x.stroke();
  }
}
// the plate's own face, before anyone draws one: two eyes and a grin
const ring = (cx, cy, r, n = 8) => Array.from({ length: n + 1 }, (_, i) => [cx + Math.cos(i / n * Math.PI * 2) * r, cy + Math.sin(i / n * Math.PI * 2) * r]);
export const STOCK = encodeFace([{ ink: 'k', pts: ring(21, 25, 3) }, { ink: 'k', pts: ring(42, 25, 3) },
  { ink: 'k', pts: Array.from({ length: 9 }, (_, i) => { const a = Math.PI * (0.15 + i * 0.7 / 8); return [32 - Math.cos(a) * 15, 33 + Math.sin(a) * 11]; }) }]);
