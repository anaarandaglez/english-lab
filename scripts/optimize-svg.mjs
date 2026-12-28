// Reduce illustration file sizes. Usage: node scripts/optimize-svg.mjs public/illustrations
import { optimize } from 'svgo';
import { readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : p.endsWith('.svg') ? [p] : []; });
let before = 0, after = 0, failed = 0;
for (const p of walk(process.argv[2])) {
  const src = readFileSync(p, 'utf8'); before += src.length;
  try {
    const out = optimize(src, { path: p, multipass: true, floatPrecision: 1, plugins: [{ name: 'preset-default', params: { overrides: { removeTitle: false, removeDesc: false } } }] }).data;
    writeFileSync(p, out); after += out.length;
  } catch (e) { failed += 1; after += src.length; }
}
console.log(`${(before / 1e6).toFixed(1)} MB → ${(after / 1e6).toFixed(1)} MB, ${failed} sin cambios`);
