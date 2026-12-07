// In-memory store with the same contract as the Supabase store. Tests only.
export function memoryStore() {
  const invites = new Map(), partners = new Map(), people = new Map(), runs = new Map(), waitlist = [], failures = [];
  return {
    _dump: () => ({ invites, partners, people, runs, waitlist }),
    async getInvite(code) { return invites.get(code) ?? null; },
    async getPerson(id) { return people.get(id) ?? null; },
    async getPartner(slug) { return partners.get(slug) ?? null; },
    async insertPartner(row) { if (partners.has(row.slug)) return "exists"; partners.set(row.slug, { ...row }); return "ok"; },
    async insertRun(run) { runs.set(run.id, { ...run }); },
    async insertInvites(list) {
      if (list.some((i) => invites.has(i.code))) return "collision";
      if (list.some((i) => i.source_partner && !partners.has(i.source_partner))) throw new Error("foreign key: partner");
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
    async listWaitlist(limit) { return [...waitlist].reverse().slice(0, limit); },
    async countFirst25() { let n = 0; for (const i of invites.values()) if (i.first25 === true) n++; return n; },
    async countFailures(visitor, since) { return failures.filter((f) => f.visitor === visitor && f.at >= since).length; },
    async recordFailure(visitor, at) { failures.push({ visitor, at }); }
  };
}
