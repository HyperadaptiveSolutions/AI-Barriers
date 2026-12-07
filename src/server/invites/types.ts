export type Invite = { code: string; owner: string | null; issued_at: string; expires_at: string; spent_at: string | null; spent_by: string | null; dev?: boolean; source_partner?: string | null; partner_hop?: number | null; session_label?: string | null; note?: string | null; issued_by?: string | null; first25?: boolean };
export type WaitlistRow = { email: string; created_at: string; first_name?: string | null; last_name?: string | null; role?: string | null; leads_ai?: string | null; roi_owner?: string | null; why?: string | null; via?: string | null };
export type Partner = { slug: string; name: string; created_at: string };
export type Person = { id: string; first_name: string; email: string; invited_by: string | null; invite_code: string; show_name: boolean; created_at: string };
export type Run = { id: string; code: string; invited_by: string | null; started_at: string; completed_at: string | null; person_id: string | null };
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
}
