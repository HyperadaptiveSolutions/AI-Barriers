// npm run content:lint
//
// R4: every participant-facing line is Melissa's. This lint REPORTS AND FAILS.
// It never rewrites copy. Pattern copied from terrain-read on 2026-12-05.
//
// It reads every source file under <root>/src and <root>/public (text files
// only) and fails on:
//   - "headwind" in any case
//   - an em dash
//   - any banned client name
//   - a file that shows the model graphic without the CC BY credit (a hidden
//     <img> that only holds the file does not count as showing it)
//
// It fails when it finds no files, so it can never pass by examining nothing.
//
// Usage: node scripts/content-lint.mjs [root]

import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, resolve, relative } from "node:path";

const ROOT = process.argv[2] ? resolve(process.cwd(), process.argv[2]) : process.cwd();
const BANS = JSON.parse(readFileSync(new URL("./lib/content-bans.json", import.meta.url), "utf8"));
const TEXT = /\.(ts|tsx|js|jsx|mjs|css|html|json|md|txt)$/;

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const s = statSync(p);
    if (s.isDirectory()) yield* walk(p);
    else if (s.isFile() && TEXT.test(name)) yield p;
  }
}

const problems = [];
let files = 0;
for (const top of ["src", "public"]) {
  const dir = join(ROOT, top);
  if (!existsSync(dir)) continue;
  for (const file of walk(dir)) {
    files++;
    const rel = relative(ROOT, file);
    const text = readFileSync(file, "utf8");
    const lines = text.split("\n");
    lines.forEach((line, i) => {
      for (const w of BANS.words) {
        if (new RegExp(w.pattern, w.flags).test(line)) problems.push(`${rel}:${i + 1}  [${w.rule}]  ${w.detail}`);
      }
      for (const n of BANS.names) {
        if (line.includes(n)) problems.push(`${rel}:${i + 1}  [${n}]  client names never appear`);
      }
    });
    // An <img ... hidden> that holds the model file is an asset holder, not the
    // graphic showing: in the ported prototype, #modelimg is never displayed, and
    // the script copies its src into the figure it renders WITH the credit
    // (acceptance test B2 checks that on screen). Every other mention counts.
    const shown = text.replace(/<img\b[^>]*\bhidden\b[^>]*>/g, (tag) => (tag.includes(BANS.modelGraphic) ? "" : tag));
    if (shown.includes(BANS.modelGraphic) && !text.includes(BANS.modelCredit)) {
      problems.push(`${rel}  [model credit]  shows ${BANS.modelGraphic} without "${BANS.modelCredit}"`);
    }
  }
}

if (files === 0) {
  console.error(`content-lint FAIL: no files under ${ROOT}/src or ${ROOT}/public. A lint that reads nothing proves nothing.`);
  process.exit(1);
}
if (problems.length > 0) {
  console.error(`content-lint FAIL: ${problems.length} problem(s)\n`);
  for (const p of problems) console.error("  " + p);
  console.error("\nThese are copy decisions for Melissa. Nothing was changed.");
  process.exit(1);
}
console.log(`content-lint: ${files} file${files === 1 ? "" : "s"} clean (barriers, em dashes, client names, model credit).`);
