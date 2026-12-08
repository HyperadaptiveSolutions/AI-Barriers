import "server-only";
import { DEFAULT_VOICE, DEFAULT_LIVE_MODEL, DEFAULT_STUDIO_MODEL } from "@/server/voice/core.mjs";
import { ownerList } from "@/server/admin/password.mjs";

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
  /** Phase 3. Supabase project URL (https origin). */
  get supabaseUrl(): string {
    return required("SUPABASE_URL");
  },
  /** Phase 3. Supabase secret key. Read only by src/server/supabase.ts. */
  get supabaseSecretKey(): string {
    return required("SUPABASE_SECRET_KEY");
  },
  /** Phase 3. Signs the run cookie. */
  get sessionSecret(): string {
    return required("SESSION_SECRET");
  },
  /** Phase 3. Melissa's admin routes (issue the first batch of codes) and the CI tests. */
  get adminSecret(): string {
    return required("ADMIN_SECRET");
  },
  /** Phase 4. Sends the map email. Read only by src/server/resend.ts. */
  get resendApiKey(): string {
    return required("RESEND_API_KEY");
  },
  /** Phase 4. Optional reply-to address for the map email, set by Melissa. */
  get replyTo(): string | null {
    return process.env.MAP_REPLY_TO || null;
  },
  /** Dec 7. The owner admin(s): an address in ADMIN_EMAIL (comma-separated for more than one) is an admin from the start and cannot be removed in the panel. */
  get adminOwners(): string[] {
    return ownerList(process.env.ADMIN_EMAIL);
  },
  /** Phase 5. Speaks the screens. Read only by src/server/voice/eleven.ts. */
  get elevenLabsApiKey(): string {
    return required("ELEVENLABS_API_KEY");
  },
  /** Phase 5. Melissa's clone by default; flippable without a deploy. */
  get voiceId(): string {
    return process.env.VOICE_ID || DEFAULT_VOICE;
  },
  get voiceLiveModel(): string {
    return process.env.VOICE_LIVE_MODEL || DEFAULT_LIVE_MODEL;
  },
  get voiceStudioModel(): string {
    return process.env.VOICE_STUDIO_MODEL || DEFAULT_STUDIO_MODEL;
  },
  /** Local runs only: "memory" keeps invites in memory. Refused on Vercel. */
  get inviteStore(): "memory" | "supabase" {
    if (process.env.INVITE_STORE === "memory") {
      if (process.env.VERCEL) throw new Error("INVITE_STORE=memory is for local runs only");
      return "memory";
    }
    return "supabase";
  },
  /** A test may backdate a code (H7) everywhere except production. */
  get allowBackdating(): boolean {
    return process.env.VERCEL_ENV !== "production";
  },
  /** Map emails per day, app-wide. Default 80, under the Resend free plan's 100. */
  get emailDailyCap(): number {
    const n = Number(process.env.EMAIL_DAILY_CAP);
    return Number.isInteger(n) && n > 0 ? n : 80;
  },
  /** Melissa's reusable developer code works on previews and local runs, never in production. */
  get allowDevCode(): boolean {
    return process.env.VERCEL_ENV !== "production";
  },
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
  /** Dec 8, $75 checkout. Optional: with no key, payment is off and every code runs as before. Read only by src/server/payments/stripe.ts. */
  get stripeSecretKey(): string {
    return required("STRIPE_SECRET_KEY");
  },
  /** Payment is on only when Stripe is configured. */
  get paymentsOn(): boolean {
    return !!process.env.STRIPE_SECRET_KEY;
  },
  /** Signs Stripe's webhook calls (Developers > Webhooks > the endpoint's signing secret). */
  get stripeWebhookSecret(): string | null {
    return process.env.STRIPE_WEBHOOK_SECRET || null;
  },
  /** Vercel sends it as a Bearer token on cron calls. Without it the re-run job refuses every call. */
  get cronSecret(): string | null {
    return process.env.CRON_SECRET || null;
  },
  /** The commit Vercel built, or null for a local build. Not a secret. */
  get commit(): string | null {
    return process.env.VERCEL_GIT_COMMIT_SHA || null;
  }
};
