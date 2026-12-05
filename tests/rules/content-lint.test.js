// R4: the content lint fails on "headwinds", em dashes, the banned client
// names, and a model graphic shown without its CC BY credit. It passes clean
// copy. Each failing case is paired with the clean fixture as a positive control,
// and the lint must report how many files it read so it cannot pass on nothing.
const test = require('node:test'); const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process'); const path = require('node:path');
const ROOT = path.join(__dirname, '..', '..');
const lint = dir => spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'content-lint.mjs'), dir], { cwd: ROOT, encoding: 'utf8' });
const FIX = path.join(ROOT, 'tests', 'fixtures');

test('clean copy passes, and the lint says how many files it read', () => {
  const r = lint(path.join(FIX, 'lint-good')); assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /content-lint: [1-9]\d* files?/);
});
test('each banned pattern is caught', () => {
  const r = lint(path.join(FIX, 'lint-bad')); assert.equal(r.status, 1);
  for (const rule of ['headwind', 'em dash', 'Greenfield', 'GE Appliances', 'Keypath', 'Paymentology', 'model credit'])
    assert.match(r.stderr, new RegExp(rule), 'missed: ' + rule);
});
test('a folder with no copy files fails rather than passing on nothing', () => {
  const r = lint(path.join(FIX, 'bundle-leak')); assert.equal(r.status, 1);
  assert.match(r.stderr, /no files/);
});
test('the real app source is clean', () => {
  const r = lint(ROOT); assert.equal(r.status, 0, r.stderr);
});
test('a hidden img that only holds the model file is not the graphic showing', () => {
  const r = lint(path.join(FIX, 'lint-hidden')); assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /content-lint: 1 file clean/);
});
