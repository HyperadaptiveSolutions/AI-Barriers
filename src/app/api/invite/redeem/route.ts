import { env } from "@/server/env";
import { completeRun } from "@/server/invites/core.mjs";
import { store } from "@/server/invites/store";
import { readSession, sessionCookie } from "@/server/session";
import { body, json } from "@/server/http";

export const dynamic = "force-dynamic";

// Reaching the map: spend the code from the run cookie and issue two new codes.
export async function POST(req: Request) {
  const s = readSession(req);
  if (!s) return json({ ok: false, reason: "no_session" }, 401);
  const b = await body(req);
  const r = await completeRun(store(), { runId: s.run, code: s.code, firstName: b?.firstName, email: b?.email }, Date.now(), undefined, { allowDev: env.allowDevCode, payments: env.paymentsOn });
  if (!r.ok) return json(r);
  return json(r, 200, { "set-cookie": sessionCookie({ ...s, person: r.personId }) });
}
