// Spend limits (Dec 6). Sliding-window counters over a small store:
// count(bucket, key, sinceIso) and add(bucket, key, atIso). Pure logic, so the
// rule tests run it against memory and the app runs it against Supabase.

/** The sorter: each call is a Claude call. */
export const sortRules = ({ run, visitor }) => [
  { key: "run:" + run, limit: 40, windowMin: 1440 },        // one run never needs more than a handful
  ...(visitor ? [{ key: "visitor:" + visitor, limit: 200, windowMin: 60 }] : []),
  { key: "all", limit: 3000, windowMin: 1440 },              // a daily ceiling for the whole app
];
/** The map email: one per run already; this is the daily ceiling. */
// 80 a day keeps the app under the Resend free plan's 100 (Melissa stays on free for now, Dec 6).
// Raise with EMAIL_DAILY_CAP once she upgrades.
export const emailRules = (cap = 80) => [{ key: "all", limit: cap, windowMin: 1440 }];
/** The waitlist: stops a script filling it. */
export const waitlistRules = (visitor) => (visitor ? [{ key: "visitor:" + visitor, limit: 5, windowMin: 60 }] : []);

/** Allow and count one call, or refuse it (and count nothing). */
export async function take(store, bucket, rules, now = Date.now()) {
  // Counted in parallel: on Vercel each count is a database round trip, and voice needs the time.
  const counts = await Promise.all(rules.map((r) => store.count(bucket, r.key, new Date(now - r.windowMin * 60 * 1000).toISOString())));
  const over = rules.findIndex((r, i) => counts[i] >= r.limit);
  if (over >= 0) return { ok: false, key: rules[over].key };
  const at = new Date(now).toISOString();
  await Promise.all(rules.map((r) => store.add(bucket, r.key, at)));
  return { ok: true };
}

export function memoryCounter() {
  const rows = [];
  return {
    async count(bucket, key, since) { return rows.filter((x) => x.bucket === bucket && x.key === key && x.at >= since).length; },
    async add(bucket, key, at) { rows.push({ bucket, key, at }); },
  };
}
