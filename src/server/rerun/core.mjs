// 45-day re-run (Melissa, Dec 8). 45 days after someone finishes, email them one free code to run it again;
// their new map shows next to the first. Pure logic over injected stores and a sender, so the rule tests run it.
import { issueRerunCode } from "../invites/core.mjs";
import { rerunEmail } from "../emails/core.mjs";
import { sendable } from "../leads/core.mjs";

export const RERUN_DAYS = 45;
export const BATCH = 40; // per daily run, well under the daily email ceiling
const DAY = 864e5;

/**
 * One pass of the daily job. Skips a lead whose person has finished again since (a newer lead for the same email),
 * and addresses that can't receive mail. A lead is marked once its email goes, so a failure retries tomorrow.
 * @returns {Promise<{ sent: number, skipped: number, failed: number }>}
 */
export async function runRerun({ leads, invites, send, origin, now = Date.now() }) {
  const cutoff = new Date(now - RERUN_DAYS * DAY).toISOString();
  const due = await leads.dueForRerun(cutoff, BATCH);
  let sent = 0, skipped = 0, failed = 0;
  for (const l of due) {
    const latest = await leads.latestFor(l.email);
    if (!sendable(l.email) || (latest && latest.id !== l.id && latest.created_at > l.created_at)) {
      await leads.markRerun(l.id, "", new Date(now).toISOString()); skipped++; continue;
    }
    const c = await issueRerunCode(invites, l.id, now);
    if (!c.ok) { failed++; continue; }
    const r = await send(rerunEmail({ email: l.email, first_name: l.first_name, first_move: l.first_move, link: `${origin}/?invite=${c.code}` }));
    if (r && "id" in r) { await leads.markRerun(l.id, c.code, new Date(now).toISOString()); sent++; } else failed++;
  }
  return { sent, skipped, failed };
}

/** The before-and-after for the re-run map: each barrier stalled or clear, then and now. */
export function compareRuns(before = [], after = []) {
  const keys = ["governance", "connectivity", "coordination", "literacy", "process"];
  const b = new Set(before), a = new Set(after);
  return { moved: keys.filter((k) => b.has(k) && !a.has(k)), stuck: keys.filter((k) => b.has(k) && a.has(k)), fresh: keys.filter((k) => !b.has(k) && a.has(k)) };
}
