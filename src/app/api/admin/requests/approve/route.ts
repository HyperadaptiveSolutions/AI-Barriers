import { approveRequest } from "@/server/invites/core.mjs";
import { approvalEmail } from "@/server/emails/core.mjs";
import { sendable } from "@/server/leads/core.mjs";
import { store } from "@/server/invites/store";
import { sendEmail } from "@/server/resend";
import { adminOf, body, json } from "@/server/http";
import { env } from "@/server/env";

export const dynamic = "force-dynamic";

// POST /api/admin/requests/approve { email, payExempt } (Melissa, Dec 8): one First 25 code for the request,
// then the approval email with the code. Approving twice sends nothing new.
export async function POST(req: Request) {
  const me = await adminOf(req);
  if (!me) return json({ error: "forbidden" }, 403);
  const b = await body(req);
  const r = await approveRequest(store(), { email: b?.email, payExempt: b?.payExempt === true, issuedBy: me.email });
  if (!r.ok) return json(r, r.reason === "already" ? 409 : 400);
  const link = `${new URL(req.url).origin}/?invite=${r.code}`;
  let sent = false;
  if (sendable(r.row.email)) {
    const m = await sendEmail({ ...approvalEmail({ email: r.row.email, first_name: r.row.first_name, code: r.code, link, expires_at: r.expires_at, payExempt: r.payExempt }), ...(env.replyTo ? { reply_to: env.replyTo } : {}) });
    sent = "id" in m;
  }
  return json({ ok: true, code: r.code, link, sent });
}
