// One-time Stripe setup (Melissa, Dec 8): the product "Finding the ROI in AI: Executive Map + Debrief" and its
// $75 one-time price, found later by lookup key. Safe to run twice: it reuses what is already there.
// Run with the key for the mode you want (sk_test_... first, sk_live_... when going live):
//   STRIPE_SECRET_KEY=sk_test_... node scripts/stripe-setup.mjs
import { PRICE_LOOKUP, PRODUCT_NAME, PRODUCT_DESCRIPTION } from "../src/server/payments/core.mjs";

const key = process.env.STRIPE_SECRET_KEY;
if (!key || !/^sk_(test|live)_/.test(key)) { console.error("Set STRIPE_SECRET_KEY to an sk_test_ or sk_live_ key."); process.exit(1); }
const call = async (path, form) => {
  const r = await fetch("https://api.stripe.com/v1" + path, { method: form ? "POST" : "GET", headers: { authorization: `Bearer ${key}`, ...(form ? { "content-type": "application/x-www-form-urlencoded" } : {}) }, body: form ? new URLSearchParams(form).toString() : undefined });
  const j = await r.json(); if (!r.ok) throw new Error(j.error?.message || r.status); return j;
};
const mode = key.startsWith("sk_live_") ? "LIVE" : "test";
const found = await call(`/prices?active=true&limit=1&lookup_keys[]=${PRICE_LOOKUP}`);
if (found.data.length) { console.log(`${mode}: already set up. Price ${found.data[0].id} ($${found.data[0].unit_amount / 100}).`); process.exit(0); }
const product = await call("/products", { name: PRODUCT_NAME, description: PRODUCT_DESCRIPTION, "metadata[source]": "ai-barriers" });
const price = await call("/prices", { product: product.id, currency: "usd", unit_amount: "7500", lookup_key: PRICE_LOOKUP, nickname: "First group" });
console.log(`${mode}: created product ${product.id} and price ${price.id} ($75, lookup key ${PRICE_LOOKUP}).`);
