import { setPayExempt } from "@/server/invites/core.mjs";
import { store } from "@/server/invites/store";
import { body, isAdmin, json } from "@/server/http";

export const dynamic = "force-dynamic";

// POST /api/admin/pay-exempt { code, exempt } (Melissa, Dec 8): a partner or comp code skips the $75, or stops skipping it.
export async function POST(req: Request) {
  if (!(await isAdmin(req))) return json({ error: "forbidden" }, 403);
  const b = await body(req);
  const r = await setPayExempt(store(), b?.code, b?.exempt);
  return r.ok ? json(r) : json(r, 400);
}
