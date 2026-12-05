// R8: the post-build check fails when server key material appears in the client
// bundle or a secret sits behind NEXT_PUBLIC_, and passes a clean bundle.
const test = require('node:test'); const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process'); const path = require('node:path'); const fs = require('node:fs'); const os = require('node:os');
const ROOT = path.join(__dirname, '..', '..');
const check = (dir, env = {}) => spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'ci-check-bundle-no-service-role.mjs'), dir], { cwd: ROOT, encoding: 'utf8', env: { PATH: process.env.PATH, ...env } });
const dir = files => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'bundle-')); for (const [n, c] of Object.entries(files)) fs.writeFileSync(path.join(d, n), c); return d; };

test('a clean bundle passes and reports what it scanned', () => {
  const r = check(dir({ 'a.js': 'console.log(1)' })); assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /scanned 1 client files, clean/);
});
test('a Supabase secret key in the bundle fails', () => {
  const r = check(dir({ 'a.js': 'const k="sb_secret_abcdefghijklmnop"' })); assert.equal(r.status, 1); assert.match(r.stderr, /server key material/);
});
test('an Anthropic key in the bundle fails', () => {
  const r = check(dir({ 'a.js': 'const k="sk-ant-abcdefghijklmnop"' })); assert.equal(r.status, 1); assert.match(r.stderr, /sk-ant-/);
});
test('a secret behind NEXT_PUBLIC_ fails', () => {
  const r = check(dir({ 'a.js': '1' }), { NEXT_PUBLIC_SUPABASE_SECRET_KEY: 'x' }); assert.equal(r.status, 1); assert.match(r.stderr, /NEXT_PUBLIC_/);
});
