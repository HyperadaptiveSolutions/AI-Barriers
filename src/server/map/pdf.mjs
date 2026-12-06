// Melissa's ending (Dec 6): a branded PDF of the map, with her logo and her offerings.
// The browser sends the map it is showing (mapData, as structured fields); this renders it.
// Links are checked against an allowlist, so a crafted request cannot put a foreign link on Melissa's letterhead.
import PDFDocument from "pdfkit";
import { join } from "node:path";

const ASSETS = join(process.cwd(), "src", "server", "map", "assets");
const C = { deep: "#3B10A5", act: "#4628D1", text: "#1A1228", muted: "#5D5470", rule: "#E7E0F0", pink: "#B4235F", cyan: "#06283A" };
const OK_LINK = /^https:\/\/(hyperadaptive\.solutions\/|cal\.com\/melissa\.m\.reeve\/)/;

const s = (v, max = 2000) => (typeof v === "string" ? v.slice(0, max) : "");
const arr = (v, max = 20) => (Array.isArray(v) ? v.slice(0, max) : []);
const link = (v) => (typeof v === "string" && OK_LINK.test(v) ? v : "");

/** Keep only the fields the PDF uses, as bounded strings. */
export function parseMap(b) {
  if (!b || typeof b !== "object") return { ok: false, reason: "body" };
  const m = {
    by: s(b.by, 200), date: s(b.date, 60), lead: s(b.lead), board: s(b.board), decision: s(b.decision, 800),
    rows: arr(b.rows, 5).map((r) => ({ bar: s(r?.bar, 60), means: s(r?.means, 400), items: arr(r?.items, 4).map((x) => s(x, 600)), cost: s(r?.cost, 600),
      clear: s(r?.clear, 800), called: s(r?.called, 80), calledUrl: link(r?.calledUrl), have: s(r?.have, 300), ex: s(r?.ex, 800) })),
    system: arr(b.system, 4).map((x) => ({ name: s(x?.name, 60), text: s(x?.text, 120) })),
    star: s(b.star, 600), starNote: s(b.starNote, 800), open: arr(b.open, 6).map((x) => s(x, 400)), fine: s(b.fine, 600),
    programs: arr(b.programs, 8).map((x) => ({ k: s(x?.k, 40), name: s(x?.name, 80), href: link(x?.href) })).filter((x) => x.href),
    book: link(b.book),
  };
  if (!m.lead) return { ok: false, reason: "lead" };
  return { ok: true, map: m };
}

export function renderMapPdf(m) {
  const doc = new PDFDocument({ size: "LETTER", margins: { top: 54, bottom: 60, left: 54, right: 54 }, info: { Title: "Your map: finding the ROI in AI", Author: "Hyperadaptive Solutions" } });
  doc.registerFont("R", join(ASSETS, "aileron-400.ttf"));
  doc.registerFont("B", join(ASSETS, "aileron-800.ttf"));
  const W = doc.page.width - 108;
  const band = () => {
    doc.save().rect(0, 0, doc.page.width, 64).fill(C.deep).restore();
    doc.image(join(ASSETS, "logo.png"), 54, 14, { height: 36 });
    doc.font("B").fontSize(9).fillColor("#FFFFFF").text("FINDING THE ROI IN AI", 54, 28, { width: W, align: "right", characterSpacing: 1.5 });
    doc.x = 54; doc.y = 92;
  };
  const foot = "Built on the Hyperadaptive Model for AI Integration. © 2026 Melissa M. Reeve, licensed CC BY 4.0. hyperadaptive.solutions/model";
  band();
  doc.on("pageAdded", band);
  const room = (h) => { if (doc.y + h > doc.page.height - 80) doc.addPage(); };
  const h3 = (t) => { room(60); doc.moveDown(0.6).font("B").fontSize(9).fillColor(C.act).text(t.toUpperCase(), { characterSpacing: 1.2 }).moveDown(0.25); };
  const p = (t, o = {}) => { if (!t) return; doc.font(o.bold ? "B" : "R").fontSize(o.size || 10.5).fillColor(o.color || C.text).text(t, { width: W, lineGap: 2, link: o.link || null, underline: !!o.link }); };

  doc.font("B").fontSize(26).fillColor(C.deep).text("Your map", { width: W });
  p([m.by, m.date].filter(Boolean).join(" · "), { color: C.muted });
  h3("Where to start"); p(m.lead, { size: 12 });
  if (m.board) { h3("What you can tell the board"); p(m.board); }
  if (m.decision) { h3("Your first move, in your words"); p(m.decision); }
  for (const r of m.rows) {
    room(120);
    doc.moveDown(0.8).moveTo(54, doc.y).lineTo(54 + W, doc.y).strokeColor(C.rule).lineWidth(1).stroke().moveDown(0.5);
    p(r.bar, { bold: true, size: 14, color: C.pink }); p(r.means, { color: C.muted, size: 9.5 });
    h3("What it's holding"); r.items.forEach((x) => p(x)); p(r.cost, { color: C.muted, size: 9.5 });
    h3("What clears it"); p(r.clear);
    if (r.called) p("Hyperadaptive calls this " + r.called + ".", r.calledUrl ? { link: r.calledUrl, color: C.act } : { color: C.muted });
    p(r.have, { color: C.muted, size: 9.5 }); p(r.ex, { color: C.muted, size: 9.5 });
  }
  if (m.system.length) { h3("Your support system today"); m.system.forEach((x) => p(x.name + ": " + x.text)); }
  h3("Your AI North Star"); p(m.star ? "“" + m.star + "”" : m.starNote);
  if (m.open.length) { h3("Open questions to take back"); m.open.forEach((q) => p(q)); }
  if (m.fine) { doc.moveDown(0.5); p(m.fine, { color: C.muted, size: 9 }); }

  doc.addPage();
  doc.font("B").fontSize(20).fillColor(C.deep).text("Where should your AI transformation start?", { width: W }).moveDown(0.6);
  for (const x of m.programs) { p(x.k, { bold: true, size: 9, color: C.muted }); p(x.name, { link: x.href, color: C.act, size: 12 }); doc.moveDown(0.5); }
  if (m.book) { doc.moveDown(0.8); p("Want to talk your map through?", { bold: true, size: 13 }); p("Book 30 minutes with Melissa", { link: m.book, color: C.act, size: 12 }); }
  doc.moveDown(2); p(foot, { color: C.muted, size: 8.5 });
  doc.end();
  return new Promise((res, rej) => { const parts = []; doc.on("data", (d) => parts.push(d)); doc.on("end", () => res(Buffer.concat(parts))); doc.on("error", rej); });
}
