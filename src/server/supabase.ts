import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { env } from "./env";

// Copied in pattern from terrain-read (2026-12-05). The one module that holds the
// secret key (R8). server-only stops a client import at build time, and
// scripts/ci-check-bundle-no-service-role.mjs checks the built bundle as well.
let cached: SupabaseClient | null = null;
export function serviceRoleClient(): SupabaseClient {
  if (cached) return cached;
  cached = createClient(env.supabaseUrl, env.supabaseSecretKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  return cached;
}
