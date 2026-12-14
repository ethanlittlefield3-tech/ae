// ---------- QR codes, drawn as an SVG in the page: no outside service ----------
// qrSvg('https://...') gives an <svg> string. Uses qrcode-generator (MIT, Kazuhiko Arase), bundled.
import qrcode from 'qrcode-generator';

export function qrSvg(text, { dark = '#0E1512', light = '#EDF3EA', quiet = 2 } = {}) {
  const q = qrcode(0, 'M'); q.addData(text); q.make();
  const n = q.getModuleCount(), s = n + quiet * 2; let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + quiet} ${r + quiet}h1v1h-1z`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${s} ${s}" shape-rendering="crispEdges" role="img" aria-label="QR code"><rect width="${s}" height="${s}" fill="${light}"/><path d="${d}" fill="${dark}"/></svg>`;
}
