import "server-only";
import { env } from "@/server/env";
import { sendEmail } from "@/server/resend";
import { paymentNotice } from "@/server/emails/core.mjs";
import type { Payment } from "@/server/invites/types";

/** Tells the owners about a payment, with the Substack comp to do by hand. Best effort. */
export async function notifyPaid(p: Payment & { name?: string | null }) {
  const to = env.adminOwners;
  if (!to.length) return;
  await sendEmail({ ...paymentNotice({ to, name: p.name, email: p.email, code: p.code, amount: p.amount }), ...(p.email ? { reply_to: p.email } : {}) });
}
