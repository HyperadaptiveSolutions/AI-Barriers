import { inviteAdmin, listAdmins, removeAdmin } from "@/server/admin/password.mjs";
import { accountStore, publicAdmin } from "@/server/admin/store";
import { counter } from "@/server/limits/store";
import { sendEmail } from "@/server/resend";
import { adminOf, body, json } from "@/server/http";
import { env } from "@/server/env";

export const dynamic = "force-dynamic";

// The Admins tab (Dec 7). Signed-in admins only.
// GET: the active admins (never a password hash), which are owners, and who is asking.
export async function GET(req: Request): Promise<Response> {
  const me = await adminOf(req);
  if (!me) return json({ error: "forbidden" }, 403);
  const owners = env.adminOwners;
  const admins = (await listAdmins(accountStore())).map((a) => ({ ...publicAdmin(a), owner: owners.includes(a.email) }));
  // An owner whose account starts at their first "Forgot password?" shows here before then too.
  for (const e of owners) if (!admins.some((a) => a.email === e)) admins.unshift({ id: "owner:" + e, email: e, name: null, created_at: null as unknown as string, has_password: false, added_by: null, owner: true });
  return json({ admins, me: me.id, owners_set: owners.length > 0 });
}

// POST { email, name }: adds an admin and emails them, and only them, a link to set their password (72 hours).
// 400 { error: email | name | exists | limit }.
export async function POST(req: Request): Promise<Response> {
  const me = await adminOf(req);
  if (!me) return json({ error: "forbidden" }, 403);
  const b = await body(req);
  const r = await inviteAdmin(accountStore(), counter(), { by: me.id, email: b?.email, name: b?.name, origin: new URL(req.url).origin });
  if (!r.ok) return json({ error: r.reason }, 400);
  const sent = await sendEmail(r.email).catch((e: unknown) => ({ error: String(e) }));
  return json({ ok: true, admin: publicAdmin(r.admin), emailed: "id" in sent });
}

// DELETE { id }: removes an admin; their sessions end. 400 { error: unknown | self | owner | last }.
export async function DELETE(req: Request): Promise<Response> {
  const me = await adminOf(req);
  if (!me) return json({ error: "forbidden" }, 403);
  const b = await body(req);
  const r = await removeAdmin(accountStore(), { by: me.id, id: b?.id, ownerEmails: env.adminOwners });
  return r.ok ? json({ ok: true }) : json({ error: r.reason }, 400);
}
