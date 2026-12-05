import "server-only";

// Lazy accessors, copied in pattern from terrain-read on 2026-12-05. Only a
// route handler reaches into env.*, so a missing variable fails that request,
// not the build. The prebuild check (scripts/check-required-env.mjs) is what
// stops a deploy with a missing variable. Empty string counts as unset.
//
// Phase 0 reads nothing secret. Later phases add getters here and the matching
// entry to scripts/lib/required-env.json in the same change.
export function required(name: string): string {
  const v = process.env[name];
  if (!v || v.length === 0) throw new Error(`Missing required env var: ${name}`);
  return v;
}

export const env = {
  /** The commit Vercel built, or null for a local build. Not a secret. */
  get commit(): string | null {
    return process.env.VERCEL_GIT_COMMIT_SHA || null;
  }
};
