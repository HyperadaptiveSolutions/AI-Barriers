import "server-only";
import { createHmac } from "node:crypto";
import { env } from "@/server/env";
import { serviceRoleClient } from "@/server/supabase";
import { memoryCounter, type Counter } from "./core.mjs";

function supabaseCounter(): Counter {
  const db = () => serviceRoleClient();
  return {
    async count(bucket, key, since) {
      const { count, error } = await db().from("rate_events").select("*", { count: "exact", head: true }).eq("bucket", bucket).eq("key", key).gte("at", since);
      if (error) throw new Error(error.message);
      return count ?? 0;
    },
    async add(bucket, key, at) {
      const { error } = await db().from("rate_events").insert({ bucket, key, at });
      if (error) throw new Error(error.message);
    },
  };
}

const g = globalThis as unknown as { __rateMemory?: Counter };
export function counter(): Counter {
  if (env.inviteStore === "memory") return (g.__rateMemory ||= memoryCounter());
  return supabaseCounter();
}

/** A keyed hash of the caller's IP: enough to count, never the address itself. */
export function visitorOf(req: Request): string | null {
  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim();
  return ip ? createHmac("sha256", env.sessionSecret).update("ip:" + ip).digest("base64url").slice(0, 32) : null;
}
