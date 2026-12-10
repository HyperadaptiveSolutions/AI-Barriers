import { guardedStart } from "@/server/invites/core.mjs";
import { env } from "@/server/env";
import { store } from "@/server/invites/store";
import { leads } from "@/server/leads/store";
import { sessionCookie } from "@/server/session";
import { body, json } from "@/server/http";
import { visitorOf } from "@/server/limits/store";

export const dynamic = "force-dynamic";

// Session start: check the code, open a run, set the run cookie. Does not spend the code.
// Limits guessing: 20 refused codes per visitor per 15 minutes.
// Dec 8: a code that still needs its $75 opens no run; the screen shows checkout instead ({ok:false, reason:"payment_required"}).
// A 45-day re-run code also returns the first run, so the map can show both side by side.
export async function POST(req: Request) {
  const b = await body(req);
  const visitor = visitorOf(req);
  const r = await guardedStart(store(), b?.code, visitor, Date.now(), { allowDev: env.allowDevCode, payments: env.paymentsOn });
  if (!r.ok) return json("inviter" in r ? { ok: false, reason: r.reason, inviter: r.inviter } : r);
  let rerun = null;
  if (r.rerunOf) {
    const l = await leads().get(r.rerunOf).catch(() => null);
    if (l) rerun = { date: l.created_at, barriers: l.barriers, startWith: l.start_with, firstMove: l.first_move };
  }
  return json({ ok: true, inviter: r.inviter, ...(r.demo ? { demo: true } : {}), ...(rerun ? { rerun } : {}) }, 200, { "set-cookie": sessionCookie({ run: r.runId, code: r.code }) });
}
