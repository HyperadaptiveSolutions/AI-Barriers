import { parseInviteEmails, inviteEmail, inviteEmailRules } from "@/server/invites/email.mjs";
import { setShowName } from "@/server/invites/core.mjs";
import { sendable } from "@/server/leads/core.mjs";
import { store } from "@/server/invites/store";
import { sendEmail } from "@/server/resend";
import { readSession } from "@/server/session";
import { body, json } from "@/server/http";
import { env } from "@/server/env";
import { take } from "@/server/limits/core.mjs";
import { counter } from "@/server/limits/store";

export const dynamic = "force-dynamic";

// POST /api/invite/send { emails: [1 or 2], first, last, own }
// Melissa's ending (Dec 6): the app emails the executive's unspent invites, one per address, naming them.
// Asking us to email someone is saying yes to showing their name, so the invitee sees "<first> invited you".
export async function POST(req: Request) {
  const s = readSession(req);
  if (!s?.person) return json({ ok: false, reason: "no_session" }, 401);
  const b = await body(req);
  const first = typeof b?.first === "string" ? b.first.trim().slice(0, 60) : "";
  const last = typeof b?.last === "string" ? b.last.trim().slice(0, 60) : "";
  if (!first) return json({ ok: false, reason: "first_name" }, 400);
  const p = parseInviteEmails(b, typeof b?.own === "string" ? b.own : "");
  if (!p.ok) return json(p, 400);
  const codes = (await store().listOwned(s.person)).filter((i) => !i.spent_at);
  await setShowName(store(), s.person, true);
  const origin = new URL(req.url).origin;
  let sent = 0;
  for (const [i, to] of p.emails.entries()) {
    const inv = codes[i];
    if (!inv) break;
    if (!sendable(to)) continue; // test addresses: accepted, never sent
    if (!(await take(counter(), "invite-email", inviteEmailRules({ run: s.run, cap: env.emailDailyCap }))).ok) break;
    const r = await sendEmail({ ...inviteEmail({ to, first, last, link: `${origin}/?invite=${inv.code}`, expires_at: inv.expires_at }), ...(env.replyTo ? { reply_to: env.replyTo } : {}) });
    if ("id" in r) sent++;
  }
  return json({ ok: true, sent });
}
