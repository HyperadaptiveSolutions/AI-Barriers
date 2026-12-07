import { adminCookie, makeAdminToken, signIn } from "@/server/admin/core.mjs";
import { accountStore } from "@/server/admin/store";
import { counter, visitorOf } from "@/server/limits/store";
import { body, json } from "@/server/http";
import { env } from "@/server/env";

export const dynamic = "force-dynamic";
const secure = () => process.env.NODE_ENV === "production";

// POST /api/admin/login { email, password }: the admin panel's sign-in. An admin's own email and password,
// or a blank email with ADMIN_SECRET (scripts, tests). 200 sets an 8-hour httpOnly cookie tied to that admin's
// version; 401 wrong; 429 locked (5 wrong in 15 minutes from one visitor).
export async function POST(req: Request): Promise<Response> {
  const b = await body(req);
  const r = await signIn(counter(), accountStore(), { visitor: visitorOf(req), email: b?.email, password: b?.password, adminSecret: env.adminSecret });
  if (!r.ok) return json({ error: r.reason }, r.reason === "locked" ? 429 : 401);
  const who = r.admin ? { a: r.admin.id, v: r.admin.version } : { a: null, v: 0 };
  return json({ ok: true }, 200, { "set-cookie": adminCookie(makeAdminToken(env.sessionSecret, env.adminSecret, Date.now(), who), secure()) });
}
