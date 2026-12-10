import { leads } from "@/server/leads/store";
import { store } from "@/server/invites/store";
import { isAdmin, json } from "@/server/http";

export const dynamic = "force-dynamic";

// The latest lead for one email address (I1 reads this). Admin only.
export async function GET(req: Request) {
  if (!(await isAdmin(req))) return json({ error: "forbidden" }, 403);
  const email = new URL(req.url).searchParams.get("email") || "";
  if (!new URL(req.url).searchParams.has("email")) return json({ leads: await recent() });
  if (!email || email.length > 200) return json({ error: "email" }, 400);
  return json({ lead: await leads().latestFor(email) });
}

// No email: the newest 500 leads for the admin panel, each with who invited them.
async function recent() {
  const rows = await leads().listRecent(500);
  const s = store();
  const people = await s.peopleByIds([...new Set(rows.map((r) => r.person_id).filter((x): x is string => !!x))]);
  const inviterIds = [...new Set(people.map((p) => p.invited_by).filter((x): x is string => !!x))];
  const inviters = await s.peopleByIds(inviterIds);
  const byId = Object.fromEntries([...people, ...inviters].map((p) => [p.id, p]));
  return rows.map((r) => {
    const p = r.person_id ? byId[r.person_id] : null, inv = p?.invited_by ? byId[p.invited_by] : null;
    return {
      created_at: r.created_at, first_name: r.first_name, last_name: r.last_name, org: r.org, email: r.email,
      barriers: r.barriers, start_with: r.start_with, first_move: r.first_move, partner: r.source_partner, demo: r.demo === true,
      invited_by: inv ? { first_name: inv.first_name, email: inv.email } : null, code: p?.invite_code ?? null,
      email_status: r.email_id ? "sent" : r.email_error ? "failed: " + r.email_error : "not sent",
    };
  });
}
