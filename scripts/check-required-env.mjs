// Prebuild guard, copied in pattern from terrain-read on 2026-12-05.
// Every variable the running app needs is checked HERE, at deploy time, so a
// misconfigured environment fails the build instead of failing the first
// executive to reach a route handler.
//
// The list lives in scripts/lib/required-env.json. Each phase adds its own
// variables there as it starts to use them. Phase 0 and phase 1 need none.
//
// Usage:
//   node scripts/check-required-env.mjs            # checks the live list
//   node scripts/check-required-env.mjs <spec>     # checks another list (tests)

import { config as loadDotenv } from "dotenv";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

for (const p of [".env.local", ".env"]) {
  if (existsSync(p)) loadDotenv({ path: p, quiet: true });
}

const specPath = process.argv[2]
  ? resolve(process.cwd(), process.argv[2])
  : join(process.cwd(), "scripts", "lib", "required-env.json");
const VARS = JSON.parse(readFileSync(specPath, "utf8"));

function looksLikePlaceholder(value) {
  const v = value.trim();
  if (v.endsWith("...")) return "ends in '...', which looks like a truncated example value";
  if (/change[-_ ]?me/i.test(v)) return "contains 'change-me'";
  if (/replace[-_ ]?me/i.test(v)) return "contains 'replace-me'";
  if (/YOUR[-_]PROJECT/i.test(v)) return "contains 'YOUR-PROJECT'";
  if (/^(todo|tbd|xxx+|placeholder|changeme|foo|bar)$/i.test(v)) return `is the literal '${v}'`;
  return null;
}

const CHECKS = {
  minLength: (n) => (v) => (v.length < n ? `must be at least ${n} characters (got ${v.length})` : null),
  httpsOrigin: () => (v) => {
    let u;
    try { u = new URL(v); } catch { return "must be an absolute https:// URL"; }
    if (u.protocol !== "https:") return `must use https:// (got ${u.protocol}//)`;
    if (!u.hostname.includes(".")) return "hostname does not look like a real domain";
    return null;
  },
  notAPublishableKey: () => (v) => {
    if (v.startsWith("sb_publishable_")) return "is a PUBLISHABLE key; route handlers need the sb_secret_ key";
    if (v.startsWith("eyJ")) return "is a legacy JWT; use the sb_secret_ key";
    return null;
  },
  anthropicKeyShape: () => (v) => {
    if (v.startsWith("sb_secret_") || v.startsWith("sb_publishable_")) return "is a Supabase key, not an Anthropic one";
    if (!v.startsWith("sk-ant-")) return "does not look like an Anthropic API key (expected an sk-ant- prefix)";
    return null;
  },
  resendKeyShape: () => (v) => (v.startsWith("re_") ? null : "does not look like a Resend API key (expected an re_ prefix)")
};

function checkFn(name) {
  const [key, arg] = name.split(":");
  if (!CHECKS[key]) throw new Error(`unknown check '${name}' in ${specPath}`);
  return CHECKS[key](arg === undefined ? undefined : Number(arg));
}

// Collect every problem before exiting, so one redeploy fixes them all.
const problems = [];
for (const spec of VARS) {
  const raw = process.env[spec.name];
  if (!raw || raw.length === 0) { problems.push({ ...spec, reason: "is not set" }); continue; }
  const placeholder = looksLikePlaceholder(raw);
  if (placeholder) { problems.push({ ...spec, reason: placeholder }); continue; }
  for (const c of spec.checks) {
    const reason = checkFn(c)(raw);
    if (reason) { problems.push({ ...spec, reason }); break; }
  }
}

if (problems.length > 0) {
  console.error(`FAIL: ${problems.length} of ${VARS.length} required env vars missing or invalid:\n`);
  for (const p of problems) {
    console.error(`  [${p.tier}] ${p.name} ${p.reason}`);
    console.error(`      needed for: ${p.why}\n`);
  }
  console.error("Set these in Vercel > Project Settings > Environment Variables, or in .env.local for a local build.");
  process.exit(1);
}

console.log(`check-required-env: ${VARS.length} vars present and well-formed (list: ${specPath.replace(process.cwd() + "/", "")}).`);
