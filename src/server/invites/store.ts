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
    async addWaitlist(row) { await one(db().from("waitlist").insert(row)); },
    listOwned: (owner) => one(db().from("invites").select("*").eq("owner", owner).order("code")),
    async countFailures(visitor, since) {
      const { count, error } = await db().from("start_failures").select("*", { count: "exact", head: true }).eq("visitor", visitor).gte("at", since);
      if (error) throw new Error(error.message);
      return count ?? 0;
    },
    async recordFailure(visitor, at) { await one(db().from("start_failures").insert({ visitor, at })); },
  };
}

const g = globalThis as unknown as { __inviteMemory?: InviteStore };
export function store(): InviteStore {
  if (env.inviteStore === "memory") {
    if (!g.__inviteMemory) {
      const m = memoryStore() as unknown as InviteStore & { _dump: () => { invites: Map<string, Record<string, unknown>> } };
      m.listOwned = async (owner) => [...m._dump().invites.values()].filter((i) => i.owner === owner) as never;
      g.__inviteMemory = m;
    }
    return g.__inviteMemory;
  }
  return supabaseStore();
}
