import { adminCookie, makeAdminToken, signIn } from "@/server/admin/core.mjs";
import { counter, visitorOf } from "@/server/limits/store";
import { body, json } from "@/server/http";
import { env } from "@/server/env";

export const dynamic = "force-dynamic";
const secure = () => process.env.NODE_ENV === "production";

// POST /api/admin/login { password }: the admin panel's sign-in. The password is the admin secret.
// 200 sets an 8-hour httpOnly cookie; 401 wrong; 429 locked (5 wrong in 15 minutes from one visitor).
export async function POST(req: Request): Promise<Response> {
  const b = await body(req);
  const r = await signIn(counter(), { visitor: visitorOf(req), password: b?.password, adminSecret: env.adminSecret });
  if (!r.ok) return json({ error: r.reason }, r.reason === "locked" ? 429 : 401);
  return json({ ok: true }, 200, { "set-cookie": adminCookie(makeAdminToken(env.sessionSecret, env.adminSecret), secure()) });
}
