"use client";
// The admin panel (Dec 6): admins issue codes, add partners, issue partner batches and read leads.
// Since Dec 7 each admin has their own sign-in, and the Admins tab adds and removes them.
// Every call goes through the admin routes; the browser only ever holds the httpOnly sign-in cookie.
import { useCallback, useEffect, useMemo, useState } from "react";
import { toCsv } from "@/admin/csv.mjs";

type Who = { first_name: string; email: string } | null;
type Code = { code: string; issued_at: string; expires_at: string; note: string | null; dev: boolean; status: "used" | "unused" | "expired"; spent_at: string | null; used_by: Who; from: Who; partner: string | null; hop: number | null; session: string | null; issued_by: string | null; first25?: boolean; pay_exempt?: boolean; rerun?: boolean; demo?: boolean };
type Req = { created_at: string; email: string; first_name: string | null; last_name: string | null; role: string | null; leads_ai: string | null; roi_owner: string | null; why: string | null; via: string | null; approved_code?: string | null; approved_at?: string | null };
type AdminRow = { id: string; email: string; name: string | null; created_at: string; has_password: boolean; owner: boolean };
type Partner = { slug: string; name: string; created_at: string };
type Lead = { created_at: string; first_name: string; last_name: string; org: string; email: string; barriers: string[]; start_with: string; first_move: string; partner: string | null; demo?: boolean; invited_by: Who; code: string | null; email_status: string };

const BARRIER: Record<string, string> = { governance: "Governance", connectivity: "Connectivity", coordination: "Coordination", literacy: "Literacy", process: "Process reinvention" };
const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : "");
const isTestEmail = (e?: string | null) => !!e && /@(example\.com|resend\.dev)$/i.test(e);
const isTestPartner = (p?: string | null) => !!p && p.startsWith("ci-");
const testCode = (c: Code) => c.dev || /^ci\b/i.test(c.note || "") || isTestPartner(c.partner) || isTestEmail(c.used_by?.email) || isTestEmail(c.from?.email);
// Demo runs (Dec 10) are test data: hidden here and kept out of the analysis.
const testLead = (l: Lead) => !!l.demo || isTestEmail(l.email) || isTestPartner(l.partner);

async function call(url: string, init?: RequestInit & { json?: unknown }) {
  const r = await fetch(url, { ...init, credentials: "same-origin", headers: { "content-type": "application/json" }, body: init?.json !== undefined ? JSON.stringify(init.json) : undefined });
  const j = await r.json().catch(() => ({}));
  return { status: r.status, j };
}
function download(name: string, text: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const linkOf = (code: string) => (typeof location === "undefined" ? "" : location.origin + "/?invite=" + code);

const TABS = { codes: "Codes", requests: "Invite requests", partners: "Partners", leads: "Leads", admins: "Admins" } as const;

export default function AdminPanel() {
  const [state, setState] = useState<"checking" | "out" | "in">("checking");
  const [tab, setTab] = useState<keyof typeof TABS>("codes");
  const [codes, setCodes] = useState<Code[]>([]);
  const [partners, setPartners] = useState<Partner[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [requests, setRequests] = useState<Req[]>([]);
  const [hideTest, setHideTest] = useState(true);

  const load = useCallback(async () => {
    const [c, l, q] = await Promise.all([call("/api/admin/codes"), call("/api/admin/leads"), call("/api/admin/requests")]);
    if (c.status === 403 || l.status === 403) { setState("out"); return; }
    setCodes(c.j.codes || []); setPartners(c.j.partners || []); setLeads(l.j.leads || []); setRequests(q.j.requests || []); setState("in");
  }, []);
  useEffect(() => { load(); }, [load]);

  if (state === "checking") return <main className="adm"><p className="muted">Loading…</p></main>;
  if (state === "out") return <SignIn onIn={load} />;
  return (
    <main className="adm">
      <header className="adm-top">
        <h1>Admin</h1>
        <nav role="tablist">
          {(Object.keys(TABS) as (keyof typeof TABS)[]).map((t) => (
            <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? "on" : ""} onClick={() => setTab(t)}>{TABS[t]}</button>
          ))}
        </nav>
        <label className="hide"><input type="checkbox" checked={hideTest} onChange={(e) => setHideTest(e.target.checked)} /> Hide test data</label>
        <button className="link" onClick={async () => { await call("/api/admin/logout", { method: "POST", json: {} }); setState("out"); }}>Sign out</button>
      </header>
      {tab === "codes" && <Codes codes={hideTest ? codes.filter((c) => !testCode(c)) : codes} reload={load} />}
      {tab === "requests" && <Requests requests={hideTest ? requests.filter((r) => !isTestEmail(r.email)) : requests} reload={load} />}
      {tab === "partners" && <Partners partners={hideTest ? partners.filter((p) => !isTestPartner(p.slug)) : partners} codes={codes} reload={load} />}
      {tab === "leads" && <Leads leads={hideTest ? leads.filter((l) => !testLead(l)) : leads} />}
      {tab === "admins" && <Admins onOut={() => setState("out")} />}
    </main>
  );
}

function SignIn({ onIn }: { onIn: () => void }) {
  const [email, setEmail] = useState(""), [pw, setPw] = useState(""), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  const go = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr("");
    const r = await call("/api/admin/login", { method: "POST", json: { email: email.trim(), password: pw } });
    setBusy(false);
    if (r.status === 200) { setPw(""); onIn(); return; }
    setErr(r.status === 429 ? "Too many wrong tries. Locked for 15 minutes." : "That password isn't right.");
  };
  return (
    <main className="adm adm-in">
      <form className="card signin" onSubmit={go}>
        <h1>Admin</h1>
        <label htmlFor="adm-email">Email</label>
        <input id="adm-email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
        <label htmlFor="adm-pw">Password</label>
        <input id="adm-pw" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} />
        <p className="err" role="alert">{err}</p>
        <button className="primary" type="submit" disabled={busy || !pw}>Sign in</button>
        <Forgot email={email} />
      </form>
    </main>
  );
}

// "Forgot password?": the link goes only to that admin's own address. The answer is the same for any address.
function Forgot({ email }: { email: string }) {
  const [open, setOpen] = useState(false), [addr, setAddr] = useState(""), [sent, setSent] = useState(false);
  if (sent) return <p className="muted" id="adm-forgot-sent" aria-live="polite">If that address belongs to an admin, a reset link is on its way. It works once, for 30 minutes.</p>;
  if (!open) return <button type="button" className="txtlink" id="adm-forgot" onClick={() => { setAddr(email); setOpen(true); }}>Forgot password?</button>;
  return (
    <div className="forgot">
      <label htmlFor="adm-forgot-email">Your admin email</label>
      <input id="adm-forgot-email" type="email" value={addr} onChange={(e) => setAddr(e.target.value)} />
      <button type="button" id="adm-forgot-send" disabled={!addr.trim()} onClick={async () => { await call("/api/admin/forgot", { method: "POST", json: { email: addr.trim() } }); setSent(true); }}>Email me a reset link</button>
    </div>
  );
}

function Issued({ codes, note }: { codes: string[]; note: string }) {
  const links = codes.map(linkOf).join("\n");
  const [copied, setCopied] = useState(false);
  return (
    <div className="card issued" aria-live="polite">
      <h3>{codes.length === 1 ? "1 new code" : `${codes.length} new codes`}{note ? `: ${note}` : ""}</h3>
      <ul className="links">{codes.map((c) => <li key={c}><code>{linkOf(c)}</code></li>)}</ul>
      <div className="row">
        <button onClick={async () => { await navigator.clipboard.writeText(links).catch(() => {}); setCopied(true); }}>{copied ? "Copied" : "Copy all links"}</button>
        <button onClick={() => download("codes.csv", toCsv(["code", "link", "note"], codes.map((c) => [c, linkOf(c), note])))}>Download CSV</button>
      </div>
      <p className="muted">Each link works once. First-group codes run through January 9; after that, 14 days.</p>
    </div>
  );
}

function Codes({ codes, reload }: { codes: Code[]; reload: () => void }) {
  const [count, setCount] = useState(5), [note, setNote] = useState(""), [err, setErr] = useState("");
  const [first25, setFirst25] = useState(false), [free, setFree] = useState(false), [demo, setDemo] = useState(false);
  const [issued, setIssued] = useState<{ codes: string[]; note: string } | null>(null);
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => { fetch("/api/invites-left", { cache: "no-store" }).then((r) => r.json()).then((j) => setLeft(typeof j.left === "number" ? j.left : null)).catch(() => {}); }, [codes]);
  const issue = async (e: React.FormEvent) => {
    e.preventDefault(); setErr("");
    const r = await call("/api/admin/invites", { method: "POST", json: { count, note, first25, payExempt: free, demo } });
    if (r.status !== 200) { setErr("Couldn't issue codes. Try a number from 1 to 50."); return; }
    setIssued({ codes: r.j.codes, note: note.trim() }); setNote(""); reload();
  };
  return (
    <section>
      <form className="card form" onSubmit={issue}>
        <h2>Issue codes</h2>
        <div className="row">
          <label>How many <input id="adm-count" type="number" min={1} max={50} value={count} onChange={(e) => setCount(Math.max(1, Math.min(50, Number(e.target.value) || 1)))} /></label>
          <label className="grow">Note (only you see it) <input id="adm-note" type="text" maxLength={80} placeholder="Board dinner Jan 8" value={note} onChange={(e) => setNote(e.target.value)} /></label>
          <label className="check"><input id="adm-first25" type="checkbox" checked={first25} onChange={(e) => setFirst25(e.target.checked)} /> First 25 (counts on the landing page)</label>
          <label className="check"><input id="adm-free" type="checkbox" checked={free} onChange={(e) => setFree(e.target.checked)} /> No payment (partner or comp)</label>
          <label className="check"><input id="adm-demo" type="checkbox" checked={demo} onChange={(e) => setDemo(e.target.checked)} /> Demo link (reusable, never expires, no payment, kept out of the data)</label>
          <button className="primary" type="submit">Issue</button>
        </div>
        {left !== null && <p className="muted">{left} of 25 first-group invites left on the landing page.</p>}
        <p className="err" role="alert">{err}</p>
      </form>
      {issued && <Issued codes={issued.codes} note={issued.note} />}
      <Table
        id="adm-codes"
        empty="No codes yet."
        head={["Code", "Status", "Issued", "Note", "From", "Issued by", "Used by", "Partner", "Payment"]}
        rows={codes.map((c) => [
          <code key="c">{c.code}</code>, <span key="s" className={"pill " + c.status}>{c.status === "used" ? "Used" : c.status === "expired" ? "Expired" : "Unused"}</span>,
          day(c.issued_at), (c.demo ? "Demo link. " : "") + (c.first25 ? "First 25. " : "") + (c.note || ""), c.from ? `${c.from.first_name} (${c.from.email})` : "Admin", c.from ? "" : c.issued_by || "Admin secret",
          c.used_by ? `${c.used_by.first_name} (${c.used_by.email}), ${day(c.spent_at)}` : "", c.partner ? `${c.partner}${c.session ? ", " + c.session : ""}${c.hop ? " (their invite)" : ""}` : "",
          c.dev ? "" : c.demo ? <DemoCell key="p" c={c} reload={reload} /> : <PayCell key="p" c={c} reload={reload} />,
        ])}
        csv={() => download("all-codes.csv", toCsv(["code", "status", "issued", "expires", "note", "from", "issued by", "used by", "used on", "partner", "session", "hop", "no payment"], codes.map((c) => [c.code, c.status, c.issued_at, c.expires_at, c.note, c.from?.email, c.from ? null : c.issued_by, c.used_by?.email, c.spent_at, c.partner, c.session, c.hop, c.pay_exempt ? "yes" : "no"])))}
      />
    </section>
  );
}

/** Dec 10: a demo link never pays and works for any number of runs until it is retired. */
function DemoCell({ c, reload }: { c: Code; reload: () => void }) {
  const [busy, setBusy] = useState(false);
  const retire = async () => { setBusy(true); await call("/api/admin/demo", { method: "POST", json: { code: c.code } }); setBusy(false); reload(); };
  return <span>Demo (free) <button disabled={busy} onClick={retire}>Retire</button></span>;
}

/** Dec 8: a code pays $75 unless it is marked "No payment" (partner, comp or re-run). One click flips it. */
function PayCell({ c, reload }: { c: Code; reload: () => void }) {
  const [busy, setBusy] = useState(false);
  if (c.rerun) return <span className="muted">Re-run (free)</span>;
  const flip = async () => { setBusy(true); await call("/api/admin/pay-exempt", { method: "POST", json: { code: c.code, exempt: !c.pay_exempt } }); setBusy(false); reload(); };
  return <span>{c.pay_exempt ? "No payment " : "$75 "}{c.status === "unused" && <button disabled={busy} onClick={flip}>{c.pay_exempt ? "Charge $75" : "Make free"}</button>}</span>;
}

function Partners({ partners, codes, reload }: { partners: Partner[]; codes: Code[]; reload: () => void }) {
  const [slug, setSlug] = useState(""), [name, setName] = useState(""), [err, setErr] = useState("");
  const [bp, setBp] = useState(""), [session, setSession] = useState(""), [count, setCount] = useState(8), [berr, setBerr] = useState("");
  const [issued, setIssued] = useState<{ codes: string[]; note: string } | null>(null);
  const add = async (e: React.FormEvent) => {
    e.preventDefault(); setErr("");
    const r = await call("/api/admin/partners", { method: "POST", json: { slug: slug.trim().toLowerCase(), name: name.trim() } });
    if (r.status === 409) return setErr("That short name is taken.");
    if (r.status !== 200) return setErr("Short name: lowercase letters, numbers and hyphens, 2 to 40 long. Name: required.");
    setBp(slug.trim().toLowerCase()); setSlug(""); setName(""); reload();
  };
  const batch = async (e: React.FormEvent) => {
    e.preventDefault(); setBerr("");
    const r = await call("/api/admin/partner-batch", { method: "POST", json: { partner: bp, session: session.trim(), count } });
    if (r.status !== 200) return setBerr("Pick a partner, name the session, and ask for 1 to 12 codes.");
    setIssued({ codes: r.j.codes, note: `${bp}, ${session.trim()}` }); setSession(""); reload();
  };
  const used = (s: string) => codes.filter((c) => c.partner === s && c.status === "used").length;
  return (
    <section>
      <div className="two">
        <form className="card form" onSubmit={add}>
          <h2>Add a partner</h2>
          <label>Name <input id="adm-pname" value={name} onChange={(e) => setName(e.target.value)} placeholder="Acme Advisory" /></label>
          <label>Short name (in your records only) <input id="adm-pslug" value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="acme" /></label>
          <p className="err" role="alert">{err}</p>
          <button className="primary" type="submit">Add partner</button>
        </form>
        <form className="card form" onSubmit={batch}>
          <h2>Codes for a partner session</h2>
          <label>Partner <select id="adm-bpartner" value={bp} onChange={(e) => setBp(e.target.value)}><option value="">Choose a partner</option>{partners.map((p) => <option key={p.slug} value={p.slug}>{p.name}</option>)}</select></label>
          <label>Session <input id="adm-bsession" maxLength={80} value={session} onChange={(e) => setSession(e.target.value)} placeholder="Jan 14 leadership offsite" /></label>
          <label>How many (1 to 12) <input id="adm-bcount" type="number" min={1} max={12} value={count} onChange={(e) => setCount(Math.max(1, Math.min(12, Number(e.target.value) || 1)))} /></label>
          <p className="err" role="alert">{berr}</p>
          <button className="primary" type="submit">Issue batch</button>
        </form>
      </div>
      {issued && <Issued codes={issued.codes} note={issued.note} />}
      <Table id="adm-partners" empty="No partners yet." head={["Partner", "Short name", "Added", "Runs finished on their codes"]} rows={partners.map((p) => [p.name, p.slug, day(p.created_at), String(used(p.slug))])} />
    </section>
  );
}

function Requests({ requests, reload }: { requests: Req[]; reload: () => void }) {
  const name = (r: Req) => [r.first_name, r.last_name].filter(Boolean).join(" ");
  const [free, setFree] = useState(false), [msg, setMsg] = useState(""), [busy, setBusy] = useState("");
  // Dec 8: Approve issues a First 25 code and emails it to them. Once approved, the row shows the code.
  const approve = async (r: Req) => {
    if (!window.confirm(`Approve ${name(r) || r.email}? They get an email with their code${free ? " (no payment)" : " and the $75 note"}.`)) return;
    setBusy(r.email); setMsg("");
    const x = await call("/api/admin/requests/approve", { method: "POST", json: { email: r.email, payExempt: free } });
    setBusy("");
    if (x.status === 200) setMsg(x.j.sent ? `Approved. ${r.email} has their code (${x.j.code}).` : `Approved with code ${x.j.code}, but the email didn't send. Send them this link: ${x.j.link}`);
    else if (x.status === 409) setMsg(`Already approved (code ${x.j.code}).`);
    else setMsg("Couldn't approve that one. Try again.");
    reload();
  };
  return (
    <section>
      <div className="card form">
        <p className="muted">Requests from the landing page. Approve sends them a First 25 code by email.</p>
        <label className="check"><input id="adm-reqfree" type="checkbox" checked={free} onChange={(e) => setFree(e.target.checked)} /> No payment (partner or comp)</label>
        {msg && <p className="muted" aria-live="polite">{msg}</p>}
      </div>
      <Table
        id="adm-requests"
        empty="No requests yet."
        head={["Date", "Name", "Email", "Role", "Leading AI", "On the hook for return", "Why", "Who sent them", ""]}
        rows={requests.map((r) => [day(r.created_at), name(r), r.email, r.role || "", r.leads_ai || "", r.roi_owner || "", r.why || "", r.via || "",
          r.approved_code ? <span key="a" className="muted">Approved {day(r.approved_at || "")}, {r.approved_code}</span> : <button key="b" className="primary" disabled={busy === r.email} onClick={() => approve(r)}>Approve</button>])}
        csv={() => download("invite-requests.csv", toCsv(["date", "first name", "last name", "email", "role", "leading ai", "roi owner", "why", "who sent them", "approved code"], requests.map((r) => [r.created_at, r.first_name, r.last_name, r.email, r.role, r.leads_ai, r.roi_owner, r.why, r.via, r.approved_code])))}
      />
    </section>
  );
}

function Leads({ leads }: { leads: Lead[] }) {
  const [q, setQ] = useState("");
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return t ? leads.filter((l) => [l.first_name, l.last_name, l.org, l.email, l.partner, l.invited_by?.email].some((v) => (v || "").toLowerCase().includes(t))) : leads;
  }, [q, leads]);
  return (
    <section>
      <div className="row search"><input id="adm-q" type="search" placeholder="Search name, company or email" value={q} onChange={(e) => setQ(e.target.value)} /><span className="muted">{shown.length} of {leads.length}</span></div>
      <Table
        id="adm-leads"
        empty="No leads yet."
        head={["Date", "Name", "Company", "Email", "Barriers hit", "Start with", "First move", "Came from", "Map email"]}
        rows={shown.map((l) => [
          day(l.created_at), `${l.first_name} ${l.last_name}`.trim(), l.org, l.email, l.barriers.map((b) => BARRIER[b] || b).join(", "), l.start_with, l.first_move,
          l.partner ? `Partner: ${l.partner}` : l.invited_by ? `${l.invited_by.first_name} (${l.invited_by.email})` : "Your code", l.email_status,
        ])}
        csv={() => download("leads.csv", toCsv(["date", "first name", "last name", "company", "email", "barriers", "start with", "first move", "partner", "invited by", "code", "map email"], shown.map((l) => [l.created_at, l.first_name, l.last_name, l.org, l.email, l.barriers, l.start_with, l.first_move, l.partner, l.invited_by?.email, l.code, l.email_status])))}
      />
    </section>
  );
}

const ADMIN_ERR: Record<string, string> = { email: "That doesn't look like an email address.", name: "Add their name.", exists: "That person is already an admin.", limit: "Too many added this hour. Try again later." };
const REMOVE_ERR: Record<string, string> = { self: "You can't remove yourself.", owner: "The owner can't be removed here.", last: "There has to be at least one admin.", unknown: "That admin is already gone." };

function Admins({ onOut }: { onOut: () => void }) {
  const [list, setList] = useState<AdminRow[]>([]), [me, setMe] = useState<string | null>(null);
  const [email, setEmail] = useState(""), [name, setName] = useState(""), [err, setErr] = useState(""), [done, setDone] = useState("");
  const load = useCallback(async () => {
    const r = await call("/api/admin/admins");
    if (r.status === 403) return onOut();
    setList(r.j.admins || []); setMe(r.j.me ?? null);
  }, [onOut]);
  useEffect(() => { load(); }, [load]);
  const add = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(""); setDone("");
    const r = await call("/api/admin/admins", { method: "POST", json: { email: email.trim(), name: name.trim() } });
    if (r.status !== 200) return setErr(ADMIN_ERR[r.j.error] || "Couldn't add them. Try again.");
    setDone(r.j.emailed ? `Added. ${email.trim()} has an email with a link to set their password (it works for 72 hours).` : `Added, but the email didn't send. Ask them to use "Forgot password?" on the sign-in page.`);
    setEmail(""); setName(""); load();
  };
  const remove = async (a: AdminRow) => {
    if (!window.confirm(`Remove ${a.name || a.email} as an admin? They are signed out right away.`)) return;
    const r = await call("/api/admin/admins", { method: "DELETE", json: { id: a.id } });
    if (r.status === 403) return onOut();
    setErr(r.status === 200 ? "" : REMOVE_ERR[r.j.error] || "Couldn't remove them."); load();
  };
  return (
    <section>
      <form className="card form" onSubmit={add}>
        <h2>Add an admin</h2>
        <div className="row">
          <label className="grow">Name <input id="adm-aname" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder="Carol" /></label>
          <label className="grow">Email <input id="adm-aemail" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="carol@company.com" /></label>
          <button className="primary" type="submit">Add</button>
        </div>
        <p className="err" role="alert">{err}</p>
        {done && <p className="muted" aria-live="polite">{done}</p>}
        <p className="muted">They get an email with a link to set their own password. Every admin can issue codes, see leads and add or remove admins.</p>
      </form>
      <Table id="adm-admins" empty="No admins yet. The owner address in Vercel (ADMIN_EMAIL) becomes the first: use Forgot password? on the sign-in page." head={["Name", "Email", "Added", "Password", ""]}
        rows={list.map((a) => [
          a.name || (a.owner ? "Owner" : ""), a.email, day(a.created_at), a.has_password ? "Set" : "Not set yet",
          a.owner ? <span key="o" className="muted">Owner</span> : a.id === me ? <span key="m" className="muted">You</span> : <button key="r" onClick={() => remove(a)}>Remove</button>,
        ])} />
    </section>
  );
}

function Table({ id, head, rows, empty, csv }: { id: string; head: string[]; rows: React.ReactNode[][]; empty: string; csv?: () => void }) {
  return (
    <div className="card tbl">
      {csv && <div className="row end"><button onClick={csv}>Download CSV</button></div>}
      {rows.length === 0 ? <p className="muted">{empty}</p> : (
        <div className="scroll"><table id={id}><thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody></table></div>
      )}
    </div>
  );
}
