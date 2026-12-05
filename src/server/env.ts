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

const EFFORTS = ["low", "medium", "high", "xhigh", "max"] as const;
type Effort = (typeof EFFORTS)[number];

export const env = {
  /** The sorter's only credential (phase 2). Checked at build by check-required-env. */
  get anthropicApiKey(): string {
    return required("ANTHROPIC_API_KEY");
  },
  /** Flippable without a deploy. Default Opus 5.5; Melissa decides any change. */
  get sorterModel(): string {
    return process.env.SORTER_MODEL || "claude-opus-5-5";
  },
  /** Sorting one answer is classification, so low effort. Flippable. */
  get sorterEffort(): Effort {
    const v = process.env.SORTER_EFFORT as Effort | undefined;
    return v && EFFORTS.includes(v) ? v : "low";
  },
  /** The commit Vercel built, or null for a local build. Not a secret. */
  get commit(): string | null {
    return process.env.VERCEL_GIT_COMMIT_SHA || null;
  }
};
