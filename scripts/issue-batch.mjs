// Partner batches (R5 addition, Dec 6). Calls the admin routes on the live site; holds no logic of its own.
//   npm run batch -- <partner-slug> "<session label>" <count 1-12>
//   npm run batch -- --add-partner <partner-slug> "<Partner name>"
// Reads from .env.local (never committed): ADMIN_SECRET, and ROI_BASE (default https://map.hyperadaptive.solutions).
// While Vercel Authentication is on, also VERCEL_BYPASS (Vercel > Settings > Deployment Protection > Protection Bypass for Automation).
import { config } from "dotenv";
config({ path: ".env.local", quiet: true });

const base = (process.env.ROI_BASE || "https://map.hyperadaptive.solutions").replace(/\/$/, "");
const secret = process.env.ADMIN_SECRET;
if (!secret) { console.error("ADMIN_SECRET is not set. Add it to .env.local."); process.exit(1); }
const headers = { "content-type": "application/json", "x-admin-secret": secret };
if (process.env.VERCEL_BYPASS) headers["x-vercel-protection-bypass"] = process.env.VERCEL_BYPASS;

const args = process.argv.slice(2);
const adding = args[0] === "--add-partner";
const [path, payload] = adding
  ? ["/api/admin/partners", { slug: args[1], name: args[2] }]
  : ["/api/admin/partner-batch", { partner: args[0], session: args[1], count: Number(args[2]) }];
if (!adding && args.length !== 3) { console.error('Usage: npm run batch -- <partner-slug> "<session label>" <count 1-12>'); process.exit(1); }

const res = await fetch(base + path, { method: "POST", headers, body: JSON.stringify(payload) });
const out = await res.json().catch(() => ({}));
if (!res.ok || !out.ok) { console.error(`Refused (${res.status}): ${out.reason || out.error || "no reason given"}`); process.exit(1); }
if (adding) console.log(`Added partner ${out.partner.slug} (${out.partner.name}).`);
else { console.log(`${out.codes.length} codes for ${payload.partner}, "${payload.session}", good for 14 days:`); for (const l of out.links) console.log(l); }
