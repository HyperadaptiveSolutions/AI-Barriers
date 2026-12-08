export declare function parseInviteEmails(body: unknown, own?: string): { ok: true; emails: string[] } | { ok: false; reason: string };
export declare function inviteEmailRules(o: { run: string; cap?: number }): { key: string; limit: number; windowMin: number }[];
export declare function inviteEmail(o: { to: string; first: string; last?: string; link: string; expires_at?: string | null }): { from: string; to: string[]; subject: string; text: string; html: string };
