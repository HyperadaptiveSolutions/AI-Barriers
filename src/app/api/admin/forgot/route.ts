import { requestReset } from "@/server/admin/password.mjs";
import { accountStore } from "@/server/admin/store";
import { counter } from "@/server/limits/store";
import { sendEmail } from "@/server/resend";
import { body, json } from "@/server/http";
import { env } from "@/server/env";

export const dynamic = "force-dynamic";

// POST /api/admin/forgot { email }: emails a one-time reset link to that address if it belongs to an admin,
// and to no other address. The answer is the same whatever happens, so it tells a stranger nothing.
export async function POST(req: Request): Promise<Response> {
  const b = await body(req);
  const r = await requestReset(accountStore(), counter(), { email: b?.email, ownerEmails: env.adminOwners, origin: new URL(req.url).origin });
  if (r.ok) {
    const sent = await sendEmail(r.email).catch((e: unknown) => ({ error: String(e) }));
    console.log("admin reset email:", "id" in sent ? "sent" : "failed " + sent.error);
  } else console.log("admin reset email: not sent,", r.reason);
  return json({ ok: true });
}
