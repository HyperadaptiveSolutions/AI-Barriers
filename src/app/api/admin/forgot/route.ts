import { requestReset } from "@/server/admin/password.mjs";
import { authStore } from "@/server/admin/store";
import { counter } from "@/server/limits/store";
import { sendEmail } from "@/server/resend";
import { json } from "@/server/http";
import { env } from "@/server/env";

export const dynamic = "force-dynamic";

// POST /api/admin/forgot: emails a one-time reset link to ADMIN_EMAIL, and to no other address.
// It takes no input. The answer is the same whatever happens, so it tells a stranger nothing.
export async function POST(req: Request): Promise<Response> {
  const r = await requestReset(authStore(), counter(), { adminEmail: env.adminEmail, origin: new URL(req.url).origin });
  if (r.ok) {
    const sent = await sendEmail(r.email);
    console.log("admin reset email:", "id" in sent ? "sent" : "failed " + sent.error);
  } else console.log("admin reset email: not sent,", r.reason);
  return json({ ok: true });
}
