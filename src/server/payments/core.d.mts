import type { Payment } from "../invites/types";
export const PRICE_LOOKUP: string;
export const PRODUCT_NAME: string;
export const PRODUCT_DESCRIPTION: string;
export function verifyWebhook(payload: string, header: string | null, secret: string | null | undefined, nowMs?: number, tolerance?: number): boolean;
export function checkoutForm(a: { price: string; code: string; origin: string; email?: string | null }): URLSearchParams;
export function paymentFrom(session: unknown, now?: number): (Payment & { name: string | null }) | null;
