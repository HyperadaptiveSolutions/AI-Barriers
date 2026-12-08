import { getCheckout } from "@/server/payments/stripe";
import { paymentFrom } from "@/server/payments/core.mjs";
import { recordPayment } from "@/server/invites/core.mjs";
import { notifyPaid } from "@/server/payments/notify";
import { store } from "@/server/invites/store";
import { body, json } from "@/server/http";
import { env } from "@/server/env";

export const dynamic = "force-dynamic";

// POST /api/checkout/confirm { code, session } (Melissa, Dec 8). The return page asks Stripe directly,
// so the run can start even if the webhook is a few seconds behind. The webhook records the same row; whichever is first wins.
export async function POST(req: Request) {
  if (!env.paymentsOn) return json({ ok: false, reason: "off" }, 404);
  const b = await body(req);
  const code = typeof b?.code === "string" ? b.code.trim().toUpperCase() : "";
  const id = typeof b?.session === "string" ? b.session : "";
  let session: Record<string, unknown>;
  try { session = await getCheckout(id); } catch { return json({ ok: false, reason: "session" }, 400); }
  const p = paymentFrom(session);
  if (!p) return json({ ok: false, reason: "unpaid" });
  if (p.code !== code) return json({ ok: false, reason: "code" }, 400);
  const r = await recordPayment(store(), p);
  if (r === "new") await notifyPaid(p).catch(() => {});
  return json({ ok: r !== "bad" });
}
