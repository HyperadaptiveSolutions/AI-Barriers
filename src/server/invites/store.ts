import "server-only";
import { env } from "@/server/env";
import { serviceRoleClient } from "@/server/supabase";
import { memoryStore } from "./memory-store.mjs";
import type { InviteStore } from "./types";

function supabaseStore(): InviteStore {
  const db = () => serviceRoleClient();
  const one = async (q: PromiseLike<{ data: unknown; error: { message: string } | null }>) => {
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    return data as never;
  };
  return {
    getInvite: (code) => one(db().from("invites").select("*").eq("code", code).maybeSingle()),
    getPerson: (id) => one(db().from("people").select("*").eq("id", id).maybeSingle()),
    getPartner: (slug) => one(db().from("partners").select("*").eq("slug", slug).maybeSingle()),
    async insertPartner(row) {
      const { error } = await db().from("partners").insert(row);
      if (!error) return "ok";
      if (error.code === "23505") return "exists";
      throw new Error(error.message);
    },
    async insertRun(run) { await one(db().from("runs").insert(run)); },
    async insertInvites(list) {
      const { error } = await db().from("invites").insert(list);
      if (!error) return "ok";
      if (error.code === "23505") return "collision";
      throw new Error(error.message);
    },
    async completeRun({ runId, code, now, person, invites }) {
      return one(db().rpc("complete_run", { p_run: runId, p_code: code, p_now: now, p_person: person, p_invites: invites }));
    },
    async setShowName(id, show) {
      const rows: unknown = await one(db().from("people").update({ show_name: show }).eq("id", id).select("id"));
      return Array.isArray(rows) && rows.length === 1;
    },
    async addWaitlist(row) {
      const { error } = await db().from("waitlist").insert(row);
      if (!error) return;
      // Before the landing migration runs, keep the email rather than lose the request.
      if (error.code === "42703" || error.code === "PGRST204") { await one(db().from("waitlist").insert({ email: row.email, created_at: row.created_at })); return; }
      throw new Error(error.message);
    },
    listWaitlist: (limit) => one(db().from("waitlist").select("*").order("created_at", { ascending: false }).limit(limit)),
    async countFirst25() {
      const { count, error } = await db().from("invites").select("*", { count: "exact", head: true }).eq("first25", true);
      if (error) throw new Error(error.message);
      return count ?? 0;
    },
    listOwned: (owner) => one(db().from("invites").select("*").eq("owner", owner).order("code")),
    listRecent: (limit) => one(db().from("invites").select("*").order("issued_at", { ascending: false }).limit(limit)),
    listPartners: () => one(db().from("partners").select("*").order("created_at", { ascending: false })),
    peopleByIds: async (ids) => (ids.length ? one(db().from("people").select("*").in("id", ids)) : []),
    async countFailures(visitor, since) {
      const { count, error } = await db().from("start_failures").select("*", { count: "exact", head: true }).eq("visitor", visitor).gte("at", since);
      if (error) throw new Error(error.message);
      return count ?? 0;
    },
    async recordFailure(visitor, at) { await one(db().from("start_failures").insert({ visitor, at })); },
    async isPaid(code) {
      const { count, error } = await db().from("payments").select("*", { count: "exact", head: true }).eq("code", code).eq("status", "paid");
      if (error) throw new Error(error.message);
      return (count ?? 0) > 0;
    },
    async insertPayment(row) {
      const { error } = await db().from("payments").insert(row);
      if (!error) return "new";
      if (error.code === "23505") return "known";
      throw new Error(error.message);
    },
    async setPayExempt(code, exempt) {
      const rows: unknown = await one(db().from("invites").update({ pay_exempt: exempt }).eq("code", code).select("code"));
      return Array.isArray(rows) && rows.length === 1;
    },
    async retireDemo(code, at) {
      const rows: unknown = await one(db().from("invites").update({ demo: false, spent_at: at }).eq("code", code).eq("demo", true).select("code"));
      return Array.isArray(rows) && rows.length === 1;
    },
    findWaitlist: (email) => one(db().from("waitlist").select("*").ilike("email", email.replace(/[%_\\]/g, "\\$&")).order("created_at", { ascending: false }).limit(1).maybeSingle()),
    async markApproved(email, code, at) {
      await one(db().from("waitlist").update({ approved_code: code, approved_at: at }).ilike("email", email.replace(/[%_\\]/g, "\\$&")).is("approved_code", null));
    },
  };
}

const g = globalThis as unknown as { __inviteMemory?: InviteStore };
export function store(): InviteStore {
  if (env.inviteStore === "memory") {
    if (!g.__inviteMemory) {
      const m = memoryStore() as unknown as InviteStore & { _dump: () => { invites: Map<string, Record<string, unknown>> } };
      m.listOwned = async (owner) => [...m._dump().invites.values()].filter((i) => i.owner === owner) as never;
      const d = m._dump() as unknown as { invites: Map<string, Record<string, string>>; partners: Map<string, unknown>; people: Map<string, unknown> };
      m.listRecent = async (limit) => [...d.invites.values()].sort((a, b) => (a.issued_at < b.issued_at ? 1 : -1)).slice(0, limit) as never;
      m.listPartners = async () => [...d.partners.values()].reverse() as never;
      m.peopleByIds = async (ids) => ids.map((id) => d.people.get(id)).filter(Boolean) as never;
      g.__inviteMemory = m;
    }
    return g.__inviteMemory;
  }
  return supabaseStore();
}
