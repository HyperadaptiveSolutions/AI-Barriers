// Prints the golden run for a reader: score, and every answer where the sorter
// disagreed with Melissa. In GitHub Actions it also writes annotations, so the
// result is readable without opening the log. Reads GOLDEN_OUT from live-sorter.js.
const fs = require('node:fs'); const path = require('node:path');
const G = require('./golden.json'); const file = process.argv[2] || process.env.GOLDEN_OUT;
const runs = JSON.parse(fs.readFileSync(file, 'utf8'));
const want = bits => G.order.filter((_, i) => bits[i] === '1').sort().join(',');
const rows = G.rows.map(([c, a, bits, flag]) => { const r = runs.find(x => x.answer === a) || { got: [], result: 'missing' };
  const got = r.got === 'ask' ? 'ask' : [...r.got].sort().join(','); return { c, a, want: want(bits), got, flag, ok: got === want(bits) || (flag === 'ask' && got === 'ask'), result: r.result }; });
const hit = rows.filter(r => r.ok).length; const fallbacks = rows.filter(r => r.result !== 'ask' && r.result !== 'barriers').length;
const head = `golden: ${hit}/${rows.length} exact (${Math.round(100 * hit / rows.length)}%), ${fallbacks} fallback(s)`;
const miss = rows.filter(r => !r.ok).map(r => `[${r.c}] want {${r.want || 'none'}} got {${r.got || 'none'}}${r.result !== 'barriers' && r.result !== 'ask' ? ' (' + r.result + ')' : ''}: ${r.a}`);
console.log(head); miss.forEach(m => console.log('  ' + m));
if (process.env.GITHUB_ACTIONS) {
  const enc = s => s.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
  console.log(`::notice title=${head}::${enc(head)}`);
  for (let i = 0; i < miss.length && i < 45; i += 5) console.log(`::notice title=golden misses ${i + 1}-${Math.min(i + 5, miss.length)}::${enc(miss.slice(i, i + 5).join('\n'))}`);
}
