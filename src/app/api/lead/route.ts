import { normalizeLead, sendable, mapEmail } from "@/server/leads/core.mjs";
import { leads } from "@/server/leads/store";
import { store } from "@/server/invites/store";
import { partnerOf } from "@/server/invites/core.mjs";
import { parseMap, renderMapPdf } from "@/server/map/pdf.mjs";
import { sendEmail } from "@/server/resend";
import { readSession } from "@/server/session";
import { body, json } from "@/server/http";
import { env } from "@/server/env";
import { emailRules, take } from "@/server/limits/core.mjs";
import { counter } from "@/server/limits/store";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Phase 4 (I1, I2): reaching the map stores the lead and emails the map, once per run.
// The run cookie must carry a person, which only /api/invite/redeem sets.
// Dec 8 (Melissa): the email is branded HTML with the map attached as a PDF (from the same fields as the
// on-screen PDF button); a re-run's lead points at the first run, so it gets no second re-run.
export async function POST(req: Request) {
  const s = readSession(req);
  if (!s || !s.person) return json({ ok: false, reason: "no_session" }, 401);
  const b = await body(req);
  const n = normalizeLead(b);
  if (!n.ok) return json(n, 400);
  const inv = await store().getInvite(s.code).catch(() => null);
  // R5 addition (Dec 6): a run on a partner's code (hop 0 or hop 1) belongs to that partner. Stored only, never shown.
  const row = await leads().insert({ ...n.lead, run_id: s.run, person_id: s.person, source_partner: await partnerOf(store(), s.code), ...(inv?.rerun_of ? { rerun_of: inv.rerun_of } : {}), ...(inv?.demo ? { demo: true } : {}) });
  if (row === "duplicate") return json({ ok: true, sent: false, reason: "duplicate" });
  if (!sendable(row.email)) return json({ ok: true, sent: false, reason: "unsendable" });
  // The daily email ceiling: the lead is kept, the email is not sent, and the row says why.
  if (!(await take(counter(), "email", emailRules(env.emailDailyCap))).ok) { await leads().setEmail(row.id, null, "daily_cap"); return json({ ok: true, sent: false, reason: "daily_cap" }); }
  // The two invites from this run go in the P.S. (unspent ones only), with their real last day.
  const origin = new URL(req.url).origin;
  const invites = (await store().listOwned(s.person)).filter((i) => !i.spent_at).map((i) => ({ url: `${origin}/?invite=${i.code}`, expires_at: i.expires_at }));
  // The PDF is best effort: if it can't be made, the email still goes, without the attachment.
  let attachments: { filename: string; content: string }[] = [];
  const pm = parseMap(b?.map);
  if (pm.ok) { try { attachments = [{ filename: "roi-map.pdf", content: (await renderMapPdf(pm.map)).toString("base64") }]; } catch (e) { console.error("map pdf", e); } }
  const r = await sendEmail({ ...mapEmail(row, { invites, pdf: attachments.length > 0 }), ...(attachments.length ? { attachments } : {}), ...(env.replyTo ? { reply_to: env.replyTo } : {}) });
  await leads().setEmail(row.id, "id" in r ? r.id : null, "error" in r ? r.error : null);
  return json({ ok: true, sent: "id" in r });
}
