// Answer-sorting test. Run: ROI_SORTER=./my-sorter.js node --test golden.test.js
// A sorter is: async (conversation, answer) => array of barrier keys, or the string "ask" when it needs a follow-up.
const test = require('node:test'); const assert = require('node:assert/strict'); const path = require('path');
const G = require('./golden.json'); const sort = require(process.env.ROI_SORTER ? path.resolve(process.env.ROI_SORTER) : path.join(__dirname, 'keyword-sorter.js'));
const want = bits => G.order.filter((_, i) => bits[i] === '1').sort().join(',');
let res;
test.before(async () => { res = await Promise.all(G.rows.map(async ([c, a, bits, flag]) => { const out = await sort(c, a); return { a, flag, want: want(bits), got: out === 'ask' ? 'ask' : [...out].sort().join(',') }; })); });
test('G1 matches Melissa\'s labels on at least 85% of answers', () => {
  const hit = res.filter(r => r.got === r.want || (r.flag === 'ask' && r.got === 'ask')).length, pct = Math.round(100 * hit / res.length);
  console.log(`exact match: ${hit}/${res.length} (${pct}%)`); assert.ok(pct >= 85, `${pct}% exact match`);
});
test('G2 answers she left unticked get no barrier', () => {
  const bad = res.filter(r => r.want === '' && r.got !== '' && r.got !== 'ask'); console.log(`unticked answers given a barrier: ${bad.length}/${res.filter(r => r.want === '').length}`); assert.equal(bad.length, 0, bad.map(r => r.a).join(' | '));
});
test('G3 never returns nothing for an answer she labeled', () => { const bad = res.filter(r => r.want !== '' && r.got === ''); assert.equal(bad.length, 0, bad.length + ' labeled answers got nothing'); });
test('G4 invoice approvals are process, never governance', () => { const r = res.find(x => /invoice step/.test(x.a)); assert.ok(!/governance/.test(r.got), 'got ' + r.got); });
test('G5 "ten percent more productive" asks a follow-up', () => { assert.equal(res.find(x => /ten percent/.test(x.a)).got, 'ask'); });
