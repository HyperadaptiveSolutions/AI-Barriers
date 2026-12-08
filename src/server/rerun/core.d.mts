export const RERUN_DAYS: number;
export function runRerun(a: { leads: unknown; invites: unknown; send: (m: { from: string; to: string[]; subject: string; text: string; html: string }) => Promise<{ id: string } | { error: string }>; origin: string; now?: number }): Promise<{ sent: number; skipped: number; failed: number }>;
export function compareRuns(before?: string[], after?: string[]): { moved: string[]; stuck: string[]; fresh: string[] };
