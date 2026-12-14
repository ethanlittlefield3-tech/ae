// Writes assets/library/catalog.json: every model in the library with its pack, size and animation names.
// Run after adding files: node tools/catalog.mjs   (reads only the GLB's JSON header, no dependencies)
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const LIB = 'assets/library', out = { packs: {}, models: [] };
const PACKS = {
  'kenney-furniture': { name: 'Kenney Furniture Kit', license: 'CC0', url: 'https://kenney.nl/assets/furniture-kit' },
  'kenney-toy-car': { name: 'Kenney Toy Car Kit', license: 'CC0', url: 'https://kenney.nl/assets/toy-car-kit' },
  'kenney-mini-characters': { name: 'Kenney Mini Characters', license: 'CC0', url: 'https://kenney.nl/assets/mini-characters' },
  'quaternius-characters': { name: 'Quaternius Ultimate Animated Character Pack', license: 'CC0', url: 'https://quaternius.com' },
  'mixamo': { name: 'Mixamo Y Bot and animations', license: 'Mixamo (Adobe): free in our games, never shared as raw files', url: 'https://www.mixamo.com' },
};
function glbJson(file) { const b = readFileSync(file); if (b.readUInt32LE(0) !== 0x46546c67) return null; const len = b.readUInt32LE(12); return JSON.parse(b.toString('utf8', 20, 20 + len)); }
for (const pack of readdirSync(LIB).filter(d => statSync(join(LIB, d)).isDirectory()).sort()) {
  out.packs[pack] = PACKS[pack] || { name: pack, license: 'see assets/LICENSES.md' };
  for (const f of readdirSync(join(LIB, pack)).filter(f => f.endsWith('.glb')).sort()) {
    const p = join(LIB, pack, f), j = glbJson(p) || {};
    out.models.push({ pack, name: f.replace(/\.glb$/, ''), file: `${pack}/${f}`, kb: Math.round(statSync(p).size / 1024), anims: (j.animations || []).map(a => a.name), skinned: !!(j.skins && j.skins.length) });
  }
}
writeFileSync(join(LIB, 'catalog.json'), JSON.stringify(out));
console.log(`${out.models.length} models in ${Object.keys(out.packs).length} packs`);
