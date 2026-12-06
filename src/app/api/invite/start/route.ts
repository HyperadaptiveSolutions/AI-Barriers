import { guardedStart } from "@/server/invites/core.mjs";
import { env } from "@/server/env";
import { store } from "@/server/invites/store";
import { sessionCookie } from "@/server/session";
import { body, json } from "@/server/http";
import { visitorOf } from "@/server/limits/store";

export const dynamic = "force-dynamic";

// Session start: check the code, open a run, set the run cookie. Does not spend the code.
// Limits guessing: 20 refused codes per visitor per 15 minutes.
export async function POST(req: Request) {
  const b = await body(req);
  const visitor = visitorOf(req);
  const r = await guardedStart(store(), b?.code, visitor, Date.now(), { allowDev: env.allowDevCode });
  if (!r.ok) return json(r);
  return json({ ok: true, inviter: r.inviter }, 200, { "set-cookie": sessionCookie({ run: r.runId, code: r.code }) });
}
