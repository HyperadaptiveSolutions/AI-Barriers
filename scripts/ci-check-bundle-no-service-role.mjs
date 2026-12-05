// Copied from terrain-read on 2026-12-05 (R8). The FACILITATOR_SECRET by-value
// check is dropped: this app has no facilitator surface in version 1.
//
// Post-build safety net. Scans the built client bundle for anything that
// looks like the server-side Supabase key and fails the build if it finds
// one. Also refuses to run if the key is exposed via a NEXT_PUBLIC_ env var
// name - that would be a naming-level leak.
//
// Usage:
//   node ci-check-bundle-no-service-role.mjs           # scans .next/static
//   node ci-check-bundle-no-service-role.mjs <dir>     # scans <dir> (for tests)

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const PATTERNS = [
  // Legacy service_role JWT header + role-claim substring.
  /eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9\.[A-Za-z0-9_-]{20,}c2VydmljZV9yb2xl/,
  // New Supabase secret-key prefix (sb_secret_...).
  /sb_secret_[A-Za-z0-9_-]{10,}/,
  // Literal role claim in case anyone stringifies the JWT payload.
  /"role":"service_role"/,
  // Anthropic API key. Added when the scoring engine landed: a key that reaches
  // the client bundle is billable by anyone who views source, and no other
  // check in the pipeline would notice.
  /sk-ant-[A-Za-z0-9_-]{10,}/
];

function secretValuePatterns() {
  return [];
}

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const s = statSync(p);
    if (s.isDirectory()) yield* walk(p);
    else if (s.isFile()) yield p;
  }
}

function envLeakCheck() {
  const leaked = Object.keys(process.env).filter(
    (k) =>
      k.startsWith("NEXT_PUBLIC_") &&
      /(SERVICE_ROLE|SECRET|ANTHROPIC|API_KEY|PASSWORD|RESEND|BYPASS)/i.test(k)
  );
  if (leaked.length > 0) {
    console.error("FAIL: server key env var exposed via NEXT_PUBLIC_:", leaked);
    process.exit(1);
  }
}

function bundleGrep(scanRoot) {
  let scanned = 0;
  const hits = [];
  const valueChecks = secretValuePatterns();
  try {
    for (const file of walk(scanRoot)) {
      if (!/\.(js|mjs|css|html|json|txt)$/.test(file)) continue;
      scanned++;
      const content = readFileSync(file, "utf8");
      for (const p of PATTERNS) {
        if (p.test(content)) hits.push({ file, pattern: p.toString() });
      }
      for (const s of valueChecks) {
        if (content.includes(s.value)) hits.push({ file, pattern: `${s.name} (by value)` });
      }
    }
  } catch (e) {
    if (e && e.code === "ENOENT") {
      console.error(`FAIL: scan root not found: ${scanRoot}`);
      process.exit(2);
    }
    throw e;
  }
  if (scanned === 0) {
    // Never pass a check that examined nothing.
    console.error(`FAIL: no client files found under ${scanRoot}`);
    process.exit(2);
  }
  if (hits.length > 0) {
    console.error("FAIL: server key material detected in client bundle:");
    for (const h of hits) console.error("  ", h.file, "matched", h.pattern);
    process.exit(1);
  }
  const checked = valueChecks.map((v) => v.name).join(", ");
  console.log(
    `ci-check-bundle-no-service-role: scanned ${scanned} client files, clean` +
      (checked ? ` (patterns + by value: ${checked}).` : ".")
  );
}

const arg = process.argv[2];
const scanRoot = arg ?? join(".next", "static");

envLeakCheck();
bundleGrep(scanRoot);
