import { startRun } from "@/server/invites/core.mjs";
import { store } from "@/server/invites/store";
import { sessionCookie } from "@/server/session";
import { body, json } from "@/server/http";

export const dynamic = "force-dynamic";

// Session start: check the code, open a run, set the run cookie. Does not spend the code.
export async function POST(req: Request) {
  const b = await body(req);
  const r = await startRun(store(), b?.code);
  if (!r.ok) return json(r);
  return json({ ok: true, inviter: r.inviter }, 200, { "set-cookie": sessionCookie({ run: r.runId, code: r.code }) });
}
