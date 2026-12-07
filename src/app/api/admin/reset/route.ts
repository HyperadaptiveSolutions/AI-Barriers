import { completeReset } from "@/server/admin/password.mjs";
import { accountStore } from "@/server/admin/store";
import { body, json } from "@/server/http";

export const dynamic = "force-dynamic";

// POST /api/admin/reset { token, password, again }: sets an admin's password from a reset or set-up link.
// 200 ok (that admin's older sessions end); 400 { error: unknown | used | expired | too_short | too_long | mismatch }.
export async function POST(req: Request): Promise<Response> {
  const b = await body(req);
  const r = await completeReset(accountStore(), { token: b?.token, password: b?.password, again: b?.again });
  return r.ok ? json({ ok: true }) : json({ error: r.reason }, 400);
}
