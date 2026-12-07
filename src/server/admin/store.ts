import "server-only";
import { env } from "@/server/env";
import { serviceRoleClient } from "@/server/supabase";
import { memoryAuthStore, type AuthStore } from "./password.mjs";

// The admin password and its reset links (Dec 7). Supabase, or memory for local runs and the rule tests.
function supabaseAuth(): AuthStore {
  const db = () => serviceRoleClient();
  return {
    async getPassword() {
      const { data, error } = await db().from("admin_password").select("hash, version, updated_at").eq("id", 1).maybeSingle();
      if (error) throw new Error(error.message);
      return data ?? null;
    },
    async setPassword(hash, at) {
      const { error } = await db().rpc("set_admin_password", { p_hash: hash, p_now: at });
      if (error) throw new Error(error.message);
    },
    async insertReset(row) {
      const { error } = await db().from("admin_resets").insert(row);
      if (error) throw new Error(error.message);
    },
    async useReset(hash, at) {
      const { data, error } = await db().rpc("use_admin_reset", { p_hash: hash, p_now: at });
      if (error) throw new Error(error.message);
      return data as "ok" | "used" | "expired" | "unknown";
    },
  };
}

const g = globalThis as unknown as { __adminAuth?: AuthStore };
export function authStore(): AuthStore {
  if (env.inviteStore === "memory") return (g.__adminAuth ||= memoryAuthStore());
  return supabaseAuth();
}

/** The current password version (0 before any password is set). Read on every admin request: a reset ends older sessions. */
export async function passwordVersion(): Promise<number> {
  return (await authStore().getPassword())?.version ?? 0;
}
