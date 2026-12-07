import { issuePartnerBatch } from "@/server/invites/core.mjs";
import { store } from "@/server/invites/store";
import { adminOf, body, json } from "@/server/http";

export const dynamic = "force-dynamic";

// Partner attribution (R5 addition, Dec 6): a batch of invite codes for one partner session.
// Admin only. Body: { partner, session, count } with count 1 to 12. Returns the codes and their links.
export async function POST(req: Request) {
  const me = await adminOf(req);
  if (!me) return json({ error: "forbidden" }, 403);
  const b = await body(req);
  const r = await issuePartnerBatch(store(), { partner: b?.partner, session: b?.session, count: b?.count, issuedBy: me.email });
  if (!r.ok) return json(r, 400);
  const origin = new URL(req.url).origin;
  return json({ ...r, links: r.codes.map((c) => `${origin}/?invite=${c}`) });
}
