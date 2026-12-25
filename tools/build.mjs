// Build: bundle src/main.js (three, PeerJS, the kit, AE) into dist/index.html + dist/js/main.js, with each mini game and the
// physics engine split into their own files that load when needed (dist/js/*-HASH.js), and copy assets/ beside it. Also viewer.html (the asset browser) and pad.html (a phone as a controller). Usage: node tools/build.mjs [--dev]
import * as esbuild from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, cpSync, existsSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { check } from './remarks.mjs';
const dev = process.argv.includes('--dev');
const PAGES = [['src/main.js', 'src/shell.html', 'index.html'], ['src/viewer.js', 'src/viewer.html', 'viewer.html'], ['src/pad.js', 'src/pad.html', 'pad.html']];
export async function build() {
  const hid = check(); if (hid.length) throw new Error(`a remark hides code: the rest of its line does not run (see tools/remarks.mjs)\n  ${hid.join('\n  ')}`);
  const kit = readFileSync('src/kit/ui.css', 'utf8'), own = readFileSync('src/ae/ae.css', 'utf8'), css = kit + '\n' + own; // the kit's look, then AE's own
  // the phone page draws none of the TV's pages: it gets the kit's look and the fonts, a third of a megabyte less to fetch before a phone can join
  const padCss = kit + '\n' + (own.match(/@font-face\s*\{[^}]*\}/g) || []).join('\n');
  const title = (readFileSync('src/kit/config.js', 'utf8').match(/title:\s*'([^']+)'/) || [])[1] || 'Nunchuck Studios';
  mkdirSync('dist', { recursive: true }); let main = 0;
  for (const [entry, shell, out] of PAGES) {
    if (!existsSync(entry)) continue;
    let tag;
    if (out === 'index.html') { // the TV page: split, so each game (and the physics engine) loads only when it is needed
      rmSync('dist/js', { recursive: true, force: true });
      const r = await esbuild.build({ entryPoints: [entry], bundle: true, format: 'esm', splitting: true, outdir: 'dist/js', entryNames: 'main', chunkNames: '[name]-[hash]', target: 'es2020', minify: !dev, sourcemap: dev ? 'inline' : false, write: true, legalComments: 'none', logLevel: 'warning', metafile: true });
      const v = createHash('sha1').update(readFileSync('dist/js/main.js')).digest('hex').slice(0, 10);
      tag = `<script type="module" src="js/main.js?v=${v}"></script>`;
    } else {
      const r = await esbuild.build({ entryPoints: [entry], bundle: true, format: 'iife', target: 'es2020', minify: !dev, sourcemap: dev ? 'inline' : false, write: false, legalComments: 'none', logLevel: 'warning' });
      tag = '<script>' + r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script') + '</script>';
    }
    // replace with functions so "$&" and friends inside the bundle stay as they are
    const html = readFileSync(shell, 'utf8').replaceAll('/*TITLE*/', () => title).replace('/*CSS*/', () => out === 'pad.html' ? padCss : css).replace('<script>/*GAME*/</script>', () => tag);
    writeFileSync('dist/' + out, html); if (!main) main = html.length + readFileSync('dist/js/main.js').length;
  }
  writeFileSync('dist/.nojekyll', '');
  // the phone controller as an app on the Home Screen (Android; an iPhone goes by the page's own tags: see src/pad.js). Its
  // scope is the controller alone, so the TV's page never opens inside it.
  writeFileSync('dist/pad.webmanifest', JSON.stringify({ id: 'pad.html', name: title + ' controller', short_name: title, start_url: 'pad.html', scope: 'pad.html', display: 'fullscreen', orientation: 'any', background_color: '#0E1512', theme_color: '#0E1512',
    icons: [192, 512].flatMap(n => ['any', 'maskable'].map(purpose => ({ src: `assets/icons/pad-${n}.png`, sizes: `${n}x${n}`, type: 'image/png', purpose }))) }));
  if (existsSync('assets')) cpSync('assets', 'dist/assets', { recursive: true, filter: s => !s.endsWith('.md') });
  return main;
}
if (import.meta.url === `file://${process.argv[1]}`) { const n = await build(); console.log(`dist/index.html ${(n / 1024 / 1024).toFixed(2)} MB`); }
