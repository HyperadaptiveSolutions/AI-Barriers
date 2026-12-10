import "server-only";
import { env } from "@/server/env";
import { serviceRoleClient } from "@/server/supabase";
import type { Lead } from "./core.mjs";

export type LeadRow = Lead & { id: string; run_id: string; person_id: string | null; source_partner: string | null; email_id: string | null; email_error: string | null; created_at: string; rerun_of?: string | null; rerun_sent_at?: string | null; rerun_code?: string | null; demo?: boolean };
export interface LeadStore {
  insert(row: Lead & { run_id: string; person_id: string | null; source_partner: string | null; rerun_of?: string | null; demo?: boolean }): Promise<LeadRow | "duplicate">;
  get(id: string): Promise<LeadRow | null>;
  /** 45-day re-run (Dec 8): first runs finished before the cutoff with no re-run email yet. */
  dueForRerun(cutoff: string, limit: number): Promise<LeadRow[]>;
  markRerun(id: string, code: string, at: string): Promise<void>;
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
    async get(id) {
      const { data, error } = await db().from("leads").select("*").eq("id", id).maybeSingle();
      if (error) throw new Error(error.message);
      return (data as LeadRow) || null;
    },
    async dueForRerun(cutoff, limit) {
      const { data, error } = await db().from("leads").select("*").lte("created_at", cutoff).is("rerun_sent_at", null).is("rerun_of", null).eq("demo", false).order("created_at").limit(limit);
      if (error) throw new Error(error.message);
      return (data as LeadRow[]) || [];
    },
    async markRerun(id, code, at) {
      const { error } = await db().from("leads").update({ rerun_code: code, rerun_sent_at: at }).eq("id", id);
      if (error) throw new Error(error.message);
    },
    async latestFor(email) {
      const { data, error } = await db().from("leads").select("*").eq("email", email).eq("demo", false).order("created_at", { ascending: false }).limit(1).maybeSingle();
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
    async get(id) { return rows.find((r) => r.id === id) || null; },
    async dueForRerun(cutoff, limit) { return rows.filter((r) => r.created_at <= cutoff && !r.rerun_sent_at && !r.rerun_of && !r.demo).slice(0, limit); },
    async markRerun(id, code, at) { const r = rows.find((x) => x.id === id); if (r) { r.rerun_code = code; r.rerun_sent_at = at; } },
    async latestFor(email) { return [...rows].reverse().find((r) => !r.demo && r.email.toLowerCase() === email.toLowerCase()) || null; },
    async listRecent(limit) { return [...rows].reverse().slice(0, limit); },
  };
}

const g = globalThis as unknown as { __leadMemory?: LeadStore };
export function leads(): LeadStore {
  if (env.inviteStore === "memory") return (g.__leadMemory ||= memoryLeads());
  return supabaseLeads();
}
