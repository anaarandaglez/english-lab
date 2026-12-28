// Fails if course content or secrets appear in the public repository or in the build.
// Usage: node scripts/check-public.mjs [directory]   (default: tracked source folders)
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const roots = process.argv[2] ? [process.argv[2]] : ['src', 'public', 'index.html', 'supabase', 'scripts'];
// Unit titles only exist in the private content repository; a few distinctive ones act as markers
// (base64 here so this file does not itself contain them).
const CONTENT_MARKERS = ["U291bmRzIGFuZCBsZXR0ZXJz", "U3RhcnRlcjogdGhlIGJ1aWxkaW5nIGJsb2Nrcw==", "TmVnYXRpdmUgaW52ZXJzaW9u", "RXJyb3IgY2xpbmlj", "Q2xhc3Nyb29tIEVuZ2xpc2g="].map((b) => Buffer.from(b, 'base64').toString('utf8'));
const SECRET_MARKERS = [/sb_secret_[A-Za-z0-9_-]{16,}/, /-----BEGIN [A-Z ]*PRIVATE KEY-----/, /AGE-SECRET-KEY-1[0-9A-Z]{20,}/];
// Legacy JWT keys: flag any token whose payload says service_role.
const serviceJwt = (text) => (text.match(/eyJ[\w-]+\.eyJ[\w-]+\.[\w-]+/g) || []).some((t) => { try { return JSON.parse(Buffer.from(t.split('.')[1], 'base64url')).role === 'service_role'; } catch { return false; } });
const SKIP = new Set(['node_modules', '.git', 'tests']);

const walk = (p) => {
  if (SKIP.has(p.split('/').pop())) return [];
  const st = statSync(p, { throwIfNoEntry: false });
  if (!st) return [];
  return st.isDirectory() ? readdirSync(p).flatMap((f) => walk(join(p, f))) : [p];
};

const problems = [];
for (const file of roots.flatMap(walk)) {
  if (/\.(png|jpe?g|woff2?|ico)$/.test(file)) continue;
  const text = readFileSync(file, 'utf8');
  for (const m of CONTENT_MARKERS) if (text.includes(m)) problems.push(`${file}: course content found`);
  if (serviceJwt(text)) problems.push(`${file}: contains a service_role key`);
  for (const re of SECRET_MARKERS) if (re.test(text) && !file.endsWith('check-public.mjs')) problems.push(`${file}: looks like a secret (${re})`);
}
if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
console.log('public check: ok');
