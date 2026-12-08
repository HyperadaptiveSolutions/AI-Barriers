import "server-only";
import { env } from "@/server/env";
import { PRICE_LOOKUP, PRODUCT_NAME, PRODUCT_DESCRIPTION, checkoutForm } from "./core.mjs";

// Stripe over its REST API, like Resend. The secret key is read here and nowhere else.
const API = "https://api.stripe.com/v1";
const auth = () => ({ authorization: `Bearer ${env.stripeSecretKey}` });

async function call(path: string, init: RequestInit = {}): Promise<Record<string, unknown>> {
  const res = await fetch(API + path, { ...init, headers: { ...auth(), ...(init.headers || {}) }, cache: "no-store" });
  const j = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) throw new Error(`stripe ${res.status} ${(j.error as { message?: string } | undefined)?.message || ""}`.trim());
  return j;
}

let cached: { id: string; at: number } | null = null;
const form = (o: Record<string, string>) => ({ method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(o).toString() });
/** The active price with our lookup key, cached for ten minutes. If the account has none yet (a fresh test
 *  or live key), it creates the product and the $75 price once, the same as scripts/stripe-setup.mjs. */
export async function priceId(): Promise<string> {
  if (cached && Date.now() - cached.at < 600e3) return cached.id;
  const j = await call(`/prices?active=true&limit=1&lookup_keys[]=${encodeURIComponent(PRICE_LOOKUP)}`);
  let id = (j.data as { id: string }[] | undefined)?.[0]?.id;
  if (!id) {
    const product = await call("/products", form({ name: PRODUCT_NAME, description: PRODUCT_DESCRIPTION, "metadata[source]": "ai-barriers" }));
    const price = await call("/prices", form({ product: String(product.id), currency: "usd", unit_amount: "7500", lookup_key: PRICE_LOOKUP, transfer_lookup_key: "true", nickname: "First group" }));
    id = String(price.id);
  }
  cached = { id, at: Date.now() };
  return id;
}

export async function createCheckout(a: { code: string; origin: string; email?: string | null }): Promise<string> {
  const form = checkoutForm({ price: await priceId(), ...a });
  const j = await call("/checkout/sessions", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: form.toString() });
  if (typeof j.url !== "string") throw new Error("stripe: no checkout url");
  return j.url;
}

export async function getCheckout(id: string): Promise<Record<string, unknown>> {
  if (!/^cs_(test|live)_[A-Za-z0-9]{10,200}$/.test(id)) throw new Error("stripe: bad session id");
  return call(`/checkout/sessions/${id}`);
}
