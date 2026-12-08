import { verifyWebhook, paymentFrom } from "@/server/payments/core.mjs";
import { recordPayment } from "@/server/invites/core.mjs";
import { notifyPaid } from "@/server/payments/notify";
import { store } from "@/server/invites/store";
import { json } from "@/server/http";
import { env } from "@/server/env";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Stripe webhook (Melissa, Dec 8). Endpoint: /api/stripe/webhook, events checkout.session.completed and
// checkout.session.async_payment_succeeded. The signature is checked on the raw body before anything is read.
export async function POST(req: Request) {
  const raw = await req.text();
  if (!verifyWebhook(raw, req.headers.get("stripe-signature"), env.stripeWebhookSecret)) return json({ ok: false }, 400);
  let event: { type?: string; data?: { object?: unknown } };
  try { event = JSON.parse(raw); } catch { return json({ ok: false }, 400); }
  if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
    const p = paymentFrom(event.data?.object);
    if (p && (await recordPayment(store(), p)) === "new") await notifyPaid(p).catch(() => {});
  }
  return json({ ok: true });
}
