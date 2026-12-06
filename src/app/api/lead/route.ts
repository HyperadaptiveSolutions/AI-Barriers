import { normalizeLead, sendable, mapEmail } from "@/server/leads/core.mjs";
import { leads } from "@/server/leads/store";
import { store } from "@/server/invites/store";
import { partnerOf } from "@/server/invites/core.mjs";
import { sendEmail } from "@/server/resend";
import { readSession } from "@/server/session";
import { body, json } from "@/server/http";
import { env } from "@/server/env";
import { emailRules, take } from "@/server/limits/core.mjs";
import { counter } from "@/server/limits/store";

export const dynamic = "force-dynamic";

// Phase 4 (I1, I2): reaching the map stores the lead and emails the map, once per run.
// The run cookie must carry a person, which only /api/invite/redeem sets.
export async function POST(req: Request) {
  const s = readSession(req);
  if (!s || !s.person) return json({ ok: false, reason: "no_session" }, 401);
  const n = normalizeLead(await body(req));
  if (!n.ok) return json(n, 400);
  // R5 addition (Dec 6): a run on a partner's code (hop 0 or hop 1) belongs to that partner. Stored only, never shown.
  const row = await leads().insert({ ...n.lead, run_id: s.run, person_id: s.person, source_partner: await partnerOf(store(), s.code) });
  if (row === "duplicate") return json({ ok: true, sent: false, reason: "duplicate" });
  if (!sendable(row.email)) return json({ ok: true, sent: false, reason: "unsendable" });
  // The daily email ceiling: the lead is kept, the email is not sent, and the row says why.
  if (!(await take(counter(), "email", emailRules(env.emailDailyCap))).ok) { await leads().setEmail(row.id, null, "daily_cap"); return json({ ok: true, sent: false, reason: "daily_cap" }); }
  // The two invites from this run go in the P.S. (unspent ones only).
  const origin = new URL(req.url).origin;
  const invites = (await store().listOwned(s.person)).filter((i) => !i.spent_at).map((i) => `${origin}/?invite=${i.code}`);
  const r = await sendEmail({ ...mapEmail(row, { invites }), ...(env.replyTo ? { reply_to: env.replyTo } : {}) });
  await leads().setEmail(row.id, "id" in r ? r.id : null, "error" in r ? r.error : null);
  return json({ ok: true, sent: "id" in r });
}
