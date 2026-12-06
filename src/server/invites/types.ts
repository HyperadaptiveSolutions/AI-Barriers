export type Invite = { code: string; owner: string | null; issued_at: string; expires_at: string; spent_at: string | null; spent_by: string | null; dev?: boolean };
export type Person = { id: string; first_name: string; email: string; invited_by: string | null; invite_code: string; show_name: boolean; created_at: string };
export type Run = { id: string; code: string; invited_by: string | null; started_at: string; completed_at: string | null; person_id: string | null };
export interface InviteStore {
  getInvite(code: string): Promise<Invite | null>;
  getPerson(id: string): Promise<Person | null>;
  insertRun(run: Run): Promise<void>;
  insertInvites(list: Invite[]): Promise<"ok" | "collision">;
  completeRun(a: { runId: string | null; code: string; now: string; person: Person; invites: Invite[] }): Promise<"ok" | "spent" | "collision">;
  setShowName(id: string, show: boolean): Promise<boolean>;
  addWaitlist(row: { email: string; created_at: string }): Promise<void>;
  listOwned(owner: string): Promise<Invite[]>;
  countFailures(visitor: string, since: string): Promise<number>;
  recordFailure(visitor: string, at: string): Promise<void>;
}
