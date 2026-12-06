import "server-only";
import { env } from "@/server/env";
import { serviceRoleClient } from "@/server/supabase";
import type { Lead } from "./core.mjs";

export type LeadRow = Lead & { id: string; run_id: string; person_id: string | null; source_partner: string | null; email_id: string | null; email_error: string | null; created_at: string };
export interface LeadStore {
  insert(row: Lead & { run_id: string; person_id: string | null; source_partner: string | null }): Promise<LeadRow | "duplicate">;
  setEmail(id: string, emailId: string | null, error: string | null): Promise<void>;
  latestFor(email: string): Promise<LeadRow | null>;
  /** Admin panel: the newest leads. */
  listRecent(limit: number): Promise<LeadRow[]>;
}

function supabaseLeads(): LeadStore {
  const db = () => serviceRoleClient();
  return {
    async insert(row) {
      const { data, error } = await db().from("leads").insert(row).select("*").single();
      if (error?.code === "23505") return "duplicate";
      if (error) throw new Error(error.message);
      return data as LeadRow;
    },
    async setEmail(id, emailId, err) {
      const { error } = await db().from("leads").update({ email_id: emailId, email_error: err }).eq("id", id);
      if (error) throw new Error(error.message);
    },
    async latestFor(email) {
      const { data, error } = await db().from("leads").select("*").eq("email", email).order("created_at", { ascending: false }).limit(1).maybeSingle();
      if (error) throw new Error(error.message);
      return (data as LeadRow) || null;
    },
    async listRecent(limit) {
      const { data, error } = await db().from("leads").select("*").order("created_at", { ascending: false }).limit(limit);
      if (error) throw new Error(error.message);
      return (data as LeadRow[]) || [];
    },
  };
}

function memoryLeads(): LeadStore {
  const rows: LeadRow[] = [];
  return {
    async insert(row) {
      if (rows.some((r) => r.run_id === row.run_id)) return "duplicate";
      const r: LeadRow = { ...row, id: crypto.randomUUID(), email_id: null, email_error: null, created_at: new Date().toISOString() };
      rows.push(r); return r;
    },
    async setEmail(id, emailId, err) { const r = rows.find((x) => x.id === id); if (r) { r.email_id = emailId; r.email_error = err; } },
    async latestFor(email) { return [...rows].reverse().find((r) => r.email.toLowerCase() === email.toLowerCase()) || null; },
    async listRecent(limit) { return [...rows].reverse().slice(0, limit); },
  };
}

const g = globalThis as unknown as { __leadMemory?: LeadStore };
export function leads(): LeadStore {
  if (env.inviteStore === "memory") return (g.__leadMemory ||= memoryLeads());
  return supabaseLeads();
}
