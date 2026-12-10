import { issueCodes } from "@/server/invites/core.mjs";
import { store } from "@/server/invites/store";
import { env } from "@/server/env";
import { adminOf, body, isAdmin, json } from "@/server/http";

export const dynamic = "force-dynamic";

// Melissa's first batch, and the tests. Needs the x-admin-secret header.
export async function POST(req: Request) {
  const me = await adminOf(req);
  if (!me) return json({ error: "forbidden" }, 403);
  const b = await body(req);
  let now = Date.now();
  if (b?.issuedAt !== undefined) {
    if (!env.allowBackdating) return json({ error: "issuedAt is refused in production" }, 400);
    now = Date.parse(String(b.issuedAt));
    if (!Number.isFinite(now)) return json({ error: "issuedAt" }, 400);
  }
  const r = await issueCodes(store(), b?.count ?? 1, now, undefined, b?.note, me.email, { first25: b?.first25 === true, payExempt: b?.payExempt === true, demo: b?.demo === true });
  return r.ok ? json(r) : json(r, 400);
}

export async function GET(req: Request) {
  if (!(await isAdmin(req))) return json({ error: "forbidden" }, 403);
  const q = new URL(req.url).searchParams;
  const code = q.get("code");
  if (code !== null) {
    if (!/^[A-Z0-9]{6}$/i.test(code)) return json({ error: "code" }, 400);
    return json({ invite: await store().getInvite(code.toUpperCase()) });
  }
  const owner = q.get("owner");
  if (!owner || !/^[0-9a-f-]{36}$/i.test(owner)) return json({ error: "owner" }, 400);
  return json({ invites: await store().listOwned(owner) });
}
