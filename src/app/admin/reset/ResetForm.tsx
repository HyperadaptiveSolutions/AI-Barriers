"use client";
// Set a new admin password from a reset link (Dec 7). The token comes from the link; the server checks it.
import { useState } from "react";

const WHY: Record<string, string> = {
  unknown: "This link isn't valid. Ask for a new one from the sign-in page.",
  used: "This link has already been used. Ask for a new one from the sign-in page.",
  expired: "This link has expired (they last 30 minutes). Ask for a new one from the sign-in page.",
  too_short: "Use at least 12 characters.",
  too_long: "Use 200 characters or fewer.",
  mismatch: "The two passwords don't match.",
};

export default function ResetForm() {
  const [pw, setPw] = useState(""), [again, setAgain] = useState(""), [err, setErr] = useState(""), [done, setDone] = useState(false), [busy, setBusy] = useState(false);
  const go = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(""); setBusy(true);
    const token = new URLSearchParams(location.search).get("token") || "";
    const r = await fetch("/api/admin/reset", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token, password: pw, again }) });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (r.ok) { setDone(true); setPw(""); setAgain(""); return; }
    setErr(WHY[j.error] || "Something went wrong. Try again.");
  };
  return (
    <main className="adm adm-in">
      {done ? (
        <div className="card signin" id="adm-reset-done">
          <h1>Password set</h1>
          <p>Every other signed-in session has ended.</p>
          <a className="primary btnlink" href="/admin">Sign in</a>
        </div>
      ) : (
        <form className="card signin" onSubmit={go}>
          <h1>New password</h1>
          <label htmlFor="adm-new1">New password (at least 12 characters)</label>
          <input id="adm-new1" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} autoFocus />
          <label htmlFor="adm-new2">Type it again</label>
          <input id="adm-new2" type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} />
          <p className="err" role="alert">{err}</p>
          <button className="primary" type="submit" disabled={busy || !pw || !again}>Set password</button>
        </form>
      )}
    </main>
  );
}
