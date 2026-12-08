import { payableCode } from "@/server/invites/core.mjs";
import { store } from "@/server/invites/store";
import { createCheckout } from "@/server/payments/stripe";
import { body, json } from "@/server/http";
import { env } from "@/server/env";
import { take, waitlistRules } from "@/server/limits/core.mjs";
import { counter, visitorOf } from "@/server/limits/store";

export const dynamic = "force-dynamic";

// POST /api/checkout { code } -> { ok, url }: a Stripe Checkout page for this code's $75 (Melissa, Dec 8).
// Only for a usable code that still needs payment. Stripe sends the buyer back to /?invite=CODE&paid=<session>.
export async function POST(req: Request) {
  if (!env.paymentsOn) return json({ ok: false, reason: "off" }, 404);
  if (!(await take(counter(), "checkout", waitlistRules(visitorOf(req)))).ok) return json({ ok: false, reason: "too_many" }, 429);
  const b = await body(req);
  const r = await payableCode(store(), b?.code, Date.now(), { allowDev: env.allowDevCode });
  if (!r.ok) return json(r, 400);
  try {
    return json({ ok: true, url: await createCheckout({ code: r.code, origin: new URL(req.url).origin }) });
  } catch (e) {
    console.error("checkout", e);
    return json({ ok: false, reason: "stripe" }, 502);
  }
}
