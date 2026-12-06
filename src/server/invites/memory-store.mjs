// In-memory store with the same contract as the Supabase store. Tests only.
export function memoryStore() {
  const invites = new Map(), people = new Map(), runs = new Map(), waitlist = [], failures = [];
  return {
    _dump: () => ({ invites, people, runs, waitlist }),
    async getInvite(code) { return invites.get(code) ?? null; },
    async getPerson(id) { return people.get(id) ?? null; },
    async insertRun(run) { runs.set(run.id, { ...run }); },
    async insertInvites(list) {
      if (list.some((i) => invites.has(i.code))) return "collision";
      for (const i of list) invites.set(i.code, { ...i });
      return "ok";
    },
    async completeRun({ runId, code, now, person, invites: fresh }) {
      const inv = invites.get(code);
      if (!inv || (inv.spent_at && !inv.dev)) return "spent";
      if (fresh.some((i) => invites.has(i.code))) return "collision";
      if (!inv.dev) { inv.spent_at = now; inv.spent_by = person.id; }
      people.set(person.id, { ...person });
      for (const i of fresh) invites.set(i.code, { ...i });
      const run = runId && runs.get(runId);
      if (run && run.code === code) { run.completed_at = now; run.person_id = person.id; }
      return "ok";
    },
    async setShowName(id, show) { const p = people.get(id); if (!p) return false; p.show_name = show; return true; },
    async addWaitlist(row) { waitlist.push({ ...row }); },
    async countFailures(visitor, since) { return failures.filter((f) => f.visitor === visitor && f.at >= since).length; },
    async recordFailure(visitor, at) { failures.push({ visitor, at }); }
  };
}
