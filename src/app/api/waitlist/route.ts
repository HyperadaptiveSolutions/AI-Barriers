import { joinWaitlist } from "@/server/invites/core.mjs";
import { store } from "@/server/invites/store";
import { body, json } from "@/server/http";
import { take, waitlistRules } from "@/server/limits/core.mjs";
import { counter, visitorOf } from "@/server/limits/store";
import { env } from "@/server/env";
import { sendEmail } from "@/server/resend";
import { requestConfirmEmail } from "@/server/emails/core.mjs";
import { sendable } from "@/server/leads/core.mjs";

export const dynamic = "force-dynamic";

const FROM = "Finding the ROI in AI <map@notification.hyperadaptive.solutions>";
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] as string);

// Request an invite (landing page, Dec 7). Stores the answers, then tells the owners by email.
// The email is best effort: a failure never reaches the visitor.
export async function POST(req: Request) {
  const b = await body(req);
  // Over the limit: say yes and store nothing, so a script learns nothing.
  if (!(await take(counter(), "waitlist", waitlistRules(visitorOf(req)))).ok) return json({ ok: true });
  const r = await joinWaitlist(store(), b && typeof b === "object" ? b : {});
  if (!r.ok) return json(r);
  await notify(r.row).catch(() => {});
  // Dec 8: the requester gets an automatic "Got it" right away. Best effort, like the note to the owners.
  if (sendable(r.row.email)) await sendEmail({ ...requestConfirmEmail(r.row), ...(env.replyTo ? { reply_to: env.replyTo } : {}) }).catch(() => {});
  return json({ ok: true });
}

async function notify(row: Record<string, string | null>) {
  const to = env.adminOwners;
  if (!to.length) return;
  const lines: [string, string | null][] = [
    ["Name", [row.first_name, row.last_name].filter(Boolean).join(" ") || null], ["Email", row.email], ["Role", row.role],
    ["Leading an AI initiative", row.leads_ai], ["On the hook for its return", row.roi_owner], ["Why", row.why], ["Who sent them", row.via],
  ];
  const text = lines.map(([k, v]) => `${k}: ${v ?? "-"}`).join("\n") + "\n\nApprove it in the admin panel (Invite requests) to send their code.";
  const html = `<p>${lines.map(([k, v]) => `<b>${esc(k)}:</b> ${esc(v ?? "-")}`).join("<br>")}</p><p>Approve it in the admin panel (Invite requests) to send their code.</p>`;
  await sendEmail({ from: FROM, to, subject: `Invite request: ${row.first_name ?? ""} ${row.last_name ?? ""}`.trim(), text, html, reply_to: row.email ?? undefined });
}
