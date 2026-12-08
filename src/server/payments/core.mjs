// $75 checkout (Melissa, Dec 8). Pure Stripe logic: no SDK, no I/O, so the rule tests run it directly.
import { createHmac, timingSafeEqual } from "node:crypto";
import { VALUE_LINE } from "../emails/core.mjs";

/** The price is found by this lookup key, in test mode and live mode alike. */
export const PRICE_LOOKUP = "roi_exec_map_75";
export const PRODUCT_NAME = "Finding the ROI in AI: Executive Map + Debrief";
export const PRODUCT_DESCRIPTION = VALUE_LINE + ". Assessment and personalized map ($245), 30-minute debrief with Melissa and Liza ($450), board-ready slide in your words ($175), 45-day re-run to see if the barrier moved ($115), 6-month Hyperadaptive Substack subscription ($90).";
export const TOLERANCE_S = 300;

/**
 * Check a Stripe-Signature header: t=<unix seconds>,v1=<hex HMAC-SHA256 of "t.payload"> (Stripe's scheme).
 * Refuses a stale timestamp, so a captured event cannot be replayed later.
 */
export function verifyWebhook(payload, header, secret, nowMs = Date.now(), tolerance = TOLERANCE_S) {
  if (typeof payload !== "string" || typeof header !== "string" || !secret) return false;
  const parts = header.split(",").map((x) => x.trim().split("="));
  const t = Number((parts.find(([k]) => k === "t") || [])[1]);
  const sigs = parts.filter(([k]) => k === "v1").map(([, v]) => v || "");
  if (!Number.isFinite(t) || !sigs.length) return false;
  if (Math.abs(nowMs / 1000 - t) > tolerance) return false;
  const want = Buffer.from(createHmac("sha256", secret).update(`${t}.${payload}`).digest("hex"));
  return sigs.some((s) => { const got = Buffer.from(s); return got.length === want.length && timingSafeEqual(got, want); });
}

/** The form body for POST /v1/checkout/sessions. The code rides in metadata and client_reference_id. */
export function checkoutForm({ price, code, origin, email }) {
  const f = new URLSearchParams();
  f.set("mode", "payment");
  f.set("line_items[0][price]", price);
  f.set("line_items[0][quantity]", "1");
  f.set("client_reference_id", code);
  f.set("metadata[code]", code);
  f.set("payment_intent_data[metadata][code]", code);
  f.set("success_url", `${origin}/?invite=${code}&paid={CHECKOUT_SESSION_ID}`);
  f.set("cancel_url", `${origin}/?invite=${code}&canceled=1`);
  f.set("allow_promotion_codes", "false");
  if (email) f.set("customer_email", email);
  return f;
}

/** A Checkout Session that is paid for this code, as a payments row; null for anything else. */
export function paymentFrom(session, now = Date.now()) {
  if (!session || session.object !== "checkout.session") return null;
  const code = (session.metadata && session.metadata.code) || session.client_reference_id;
  if (typeof code !== "string" || !code || session.payment_status !== "paid") return null;
  const d = session.customer_details || {};
  return {
    session_id: session.id, code, amount: Number(session.amount_total) || 0, currency: String(session.currency || "usd"),
    status: "paid", email: d.email || session.customer_email || null, name: d.name || null, livemode: session.livemode === true, paid_at: new Date(now).toISOString(),
  };
}
