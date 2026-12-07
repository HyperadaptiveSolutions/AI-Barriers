import { adminCookie, makeAdminToken, signIn } from "@/server/admin/core.mjs";
import { authStore } from "@/server/admin/store";
import { counter, visitorOf } from "@/server/limits/store";
import { body, json } from "@/server/http";
import { env } from "@/server/env";

export const dynamic = "force-dynamic";
const secure = () => process.env.NODE_ENV === "production";

// POST /api/admin/login { password }: the admin panel's sign-in. Melissa's password (set through a reset link)
// or ADMIN_SECRET (scripts, tests). 200 sets an 8-hour httpOnly cookie tied to the password's version;
// 401 wrong; 429 locked (5 wrong in 15 minutes from one visitor).
export async function POST(req: Request): Promise<Response> {
  const b = await body(req);
  const pw = await authStore().getPassword();
  const r = await signIn(counter(), { visitor: visitorOf(req), password: b?.password, adminSecret: env.adminSecret, passwordHash: pw?.hash ?? null });
  if (!r.ok) return json({ error: r.reason }, r.reason === "locked" ? 429 : 401);
  return json({ ok: true }, 200, { "set-cookie": adminCookie(makeAdminToken(env.sessionSecret, env.adminSecret, Date.now(), pw?.version ?? 0), secure()) });
}
