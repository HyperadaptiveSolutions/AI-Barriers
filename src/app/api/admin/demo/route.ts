import { retireDemo } from "@/server/invites/core.mjs";
import { store } from "@/server/invites/store";
import { body, isAdmin, json } from "@/server/http";

export const dynamic = "force-dynamic";

// POST /api/admin/demo { code } (Melissa, Dec 10): retire a demo link. It stops working at once and shows as used.
export async function POST(req: Request) {
  if (!(await isAdmin(req))) return json({ error: "forbidden" }, 403);
  const b = await body(req);
  const r = await retireDemo(store(), b?.code);
  return r.ok ? json(r) : json(r, 400);
}
