import "server-only";
import { env } from "@/server/env";
import { serviceRoleClient } from "@/server/supabase";
import { memoryAccountStore, type AccountStore, type Admin } from "./password.mjs";

// Admin accounts and their reset links (Dec 7). Supabase, or memory for local runs and the rule tests.
const COLS = "id, email, name, password_hash, version, added_by, created_at, password_set_at, removed_at";
function supabaseAccounts(): AccountStore {
  const db = () => serviceRoleClient();
  const fail = (e: { message: string } | null) => { if (e) throw new Error(e.message); };
  return {
    async getByEmail(email) {
      const { data, error } = await db().from("admins").select(COLS).eq("email", email).is("removed_at", null).maybeSingle();
      fail(error); return (data as Admin) ?? null;
    },
    async getById(id) {
      if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
      const { data, error } = await db().from("admins").select(COLS).eq("id", id).is("removed_at", null).maybeSingle();
      fail(error); return (data as Admin) ?? null;
    },
    async listActive() {
      const { data, error } = await db().from("admins").select(COLS).is("removed_at", null).order("created_at", { ascending: true });
      fail(error); return (data as Admin[]) ?? [];
    },
    async insertAdmin(row) {
      const { data, error } = await db().from("admins").insert(row).select(COLS).single();
      if (error && error.code === "23505") return "exists";
      fail(error); return data as Admin;
    },
    async removeAdmin(id, at) {
      const a = await this.getById(id);
      if (!a) return;
      const { error } = await db().from("admins").update({ removed_at: at, version: a.version + 1, password_hash: null }).eq("id", id);
      fail(error);
    },
    async insertReset(row) {
      const { error } = await db().from("admin_resets").insert(row);
      fail(error);
    },
    async useReset(hash, pwHash, at) {
      const { data, error } = await db().rpc("use_admin_link", { p_hash: hash, p_password_hash: pwHash, p_now: at });
      fail(error); return data as "ok" | "used" | "expired" | "unknown";
    },
  };
}

const g = globalThis as unknown as { __adminAccounts?: AccountStore };
export function accountStore(): AccountStore {
  if (env.inviteStore === "memory") return (g.__adminAccounts ||= memoryAccountStore());
  return supabaseAccounts();
}

/** The data an admin page may show about an admin: never the hash. */
export const publicAdmin = (a: Admin) => ({ id: a.id, email: a.email, name: a.name, created_at: a.created_at, has_password: !!a.password_hash, added_by: a.added_by });
