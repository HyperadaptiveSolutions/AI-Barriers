import { completeReset } from "@/server/admin/password.mjs";
import { authStore } from "@/server/admin/store";
import { body, json } from "@/server/http";

export const dynamic = "force-dynamic";

// POST /api/admin/reset { token, password, again }: sets the admin password from a reset link.
// 200 ok (every older session ends); 400 { error: unknown | used | expired | too_short | too_long | mismatch }.
export async function POST(req: Request): Promise<Response> {
  const b = await body(req);
  const r = await completeReset(authStore(), { token: b?.token, password: b?.password, again: b?.again });
  return r.ok ? json({ ok: true }) : json({ error: r.reason }, 400);
}
