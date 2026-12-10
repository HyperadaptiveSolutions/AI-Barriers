export type Invite = { code: string; owner: string | null; issued_at: string; expires_at: string; spent_at: string | null; spent_by: string | null; dev?: boolean; source_partner?: string | null; partner_hop?: number | null; session_label?: string | null; note?: string | null; issued_by?: string | null; first25?: boolean; pay_exempt?: boolean; rerun_of?: string | null; demo?: boolean };
export type WaitlistRow = { email: string; created_at: string; first_name?: string | null; last_name?: string | null; role?: string | null; leads_ai?: string | null; roi_owner?: string | null; why?: string | null; via?: string | null; approved_code?: string | null; approved_at?: string | null };
export type Partner = { slug: string; name: string; created_at: string };
export type Person = { id: string; first_name: string; email: string; invited_by: string | null; invite_code: string; show_name: boolean; created_at: string };
export type Run = { id: string; code: string; invited_by: string | null; started_at: string; completed_at: string | null; person_id: string | null };
/** One paid Stripe Checkout Session (Melissa, Dec 8). */
export type Payment = { session_id: string; code: string; amount: number; currency: string; status: string; email: string | null; livemode: boolean; paid_at: string };
export interface InviteStore {
  getInvite(code: string): Promise<Invite | null>;
  getPerson(id: string): Promise<Person | null>;
  getPartner(slug: string): Promise<Partner | null>;
  insertPartner(row: Partner): Promise<"ok" | "exists">;
  insertRun(run: Run): Promise<void>;
  insertInvites(list: Invite[]): Promise<"ok" | "collision">;
  completeRun(a: { runId: string | null; code: string; now: string; person: Person; invites: Invite[] }): Promise<"ok" | "spent" | "collision">;
  setShowName(id: string, show: boolean): Promise<boolean>;
  addWaitlist(row: WaitlistRow): Promise<void>;
  /** Admin panel: the newest invite requests. */
  listWaitlist(limit: number): Promise<WaitlistRow[]>;
  /** Codes tagged as the first 25 when issued (landing page counter). */
  countFirst25(): Promise<number>;
  listOwned(owner: string): Promise<Invite[]>;
  /** Admin panel: the newest codes, and the people they name. */
  listRecent(limit: number): Promise<Invite[]>;
  listPartners(): Promise<Partner[]>;
  peopleByIds(ids: string[]): Promise<Person[]>;
  countFailures(visitor: string, since: string): Promise<number>;
  recordFailure(visitor: string, at: string): Promise<void>;
  isPaid(code: string): Promise<boolean>;
  insertPayment(row: Payment): Promise<"new" | "known">;
  setPayExempt(code: string, exempt: boolean): Promise<boolean>;
  /** Demo link (Dec 10): turn a demo code off and mark it used. */
  retireDemo(code: string, at: string): Promise<boolean>;
  findWaitlist(email: string): Promise<WaitlistRow | null>;
  markApproved(email: string, code: string, at: string): Promise<void>;
}
