import { timingSafeEqual } from "node:crypto";
import { runRerun } from "@/server/rerun/core.mjs";
import { leads } from "@/server/leads/store";
import { store } from "@/server/invites/store";
import { sendEmail } from "@/server/resend";
import { SITE } from "@/server/emails/core.mjs";
import { json } from "@/server/http";
import { env } from "@/server/env";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Daily at 9 AM Mountain (vercel.json). Vercel sends Authorization: Bearer <CRON_SECRET>. No secret set, no run.
// Links point at the live site, so a preview's cron never sends anyone to a preview.
export async function GET(req: Request) {
  const want = env.cronSecret;
  const got = Buffer.from(req.headers.get("authorization") || "");
  const exp = Buffer.from(want ? `Bearer ${want}` : "");
  if (!want || got.length !== exp.length || !timingSafeEqual(got, exp)) return json({ ok: false }, 401);
  if (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== "production") return json({ ok: true, skipped: "not production" });
  const r = await runRerun({ leads: leads(), invites: store(), send: sendEmail, origin: SITE });
  return json({ ok: true, ...r });
}
