import { store } from "@/server/invites/store";
import { isAdmin, json } from "@/server/http";

export const dynamic = "force-dynamic";

// GET /api/admin/codes: the newest 500 codes for the admin panel, with the people they name.
export async function GET(req: Request): Promise<Response> {
  if (!(await isAdmin(req))) return json({ error: "forbidden" }, 403);
  const s = store();
  const [codes, partners] = await Promise.all([s.listRecent(500), s.listPartners()]);
  const ids = [...new Set(codes.flatMap((c) => [c.owner, c.spent_by]).filter((x): x is string => !!x))];
  const people = await s.peopleByIds(ids);
  const who = Object.fromEntries(people.map((p) => [p.id, { first_name: p.first_name, email: p.email }]));
  const now = Date.now();
  return json({
    partners,
    codes: codes.map((c) => ({
      code: c.code, issued_at: c.issued_at, expires_at: c.expires_at, note: c.note ?? null, dev: !!c.dev,
      status: c.demo === true ? "unused" : c.spent_at ? "used" : Date.parse(c.expires_at) <= now ? "expired" : "unused",
      spent_at: c.spent_at, used_by: c.spent_by ? who[c.spent_by] ?? null : null, from: c.owner ? who[c.owner] ?? null : null,
      partner: c.source_partner ?? null, hop: c.partner_hop ?? null, session: c.session_label ?? null, issued_by: c.issued_by ?? null, first25: c.first25 === true, pay_exempt: c.pay_exempt === true, rerun: !!c.rerun_of, demo: c.demo === true,
    })),
  });
}
