import { addPartner } from "@/server/invites/core.mjs";
import { store } from "@/server/invites/store";
import { body, isAdmin, json } from "@/server/http";

export const dynamic = "force-dynamic";

// Partner attribution (R5 addition, Dec 6): add a partner. Admin only. Body: { slug, name }.
export async function POST(req: Request) {
  if (!(await isAdmin(req))) return json({ error: "forbidden" }, 403);
  const b = await body(req);
  const r = await addPartner(store(), { slug: b?.slug, name: b?.name });
  return json(r, r.ok ? 200 : r.reason === "exists" ? 409 : 400);
}
