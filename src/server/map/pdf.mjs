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
    // Dec 8 (Melissa): the board-ready slide, page 1. Their board line, the held-up -> barrier -> change rows, and their first move.
    slide: b.slide && typeof b.slide === "object" ? {
      line: s(b.slide.line, 600), move: s(b.slide.move, 800),
      rows: arr(b.slide.rows, 5).map((r) => ({ held: s(r?.held, 200), barrier: s(r?.barrier, 60), change: s(r?.change, 120), fix: s(r?.fix, 400) })).filter((r) => r.barrier),
    } : null,
  };
  if (!m.lead) return { ok: false, reason: "lead" };
  return { ok: true, map: m };
}

/** Page 1 when the map has a board line: one 16:9 slide the executive can drop into a board deck. */
function boardSlide(doc, m) {
  const sl = m.slide, PW = doc.page.width, PH = doc.page.height, X = 48, SW = PW - 96;
  doc.save().rect(0, 0, PW, 54).fill(C.deep).restore();
  doc.image(join(ASSETS, "logo.png"), X, 12, { height: 30 });
  doc.font("B").fontSize(9).fillColor("#FFFFFF").text("FINDING THE ROI IN AI", X, 23, { width: SW, align: "right", characterSpacing: 1.5 });
  doc.font("B").fontSize(10).fillColor(C.act).text("FOR THE BOARD", X, 78, { characterSpacing: 1.4 });
  const big = sl.line.length > 180 ? 22 : 26;
  doc.font("B").fontSize(big).fillColor(C.deep).text(sl.line, X, 96, { width: SW, lineGap: 3 });
  let y = doc.y + 18;
  const cols = [0.3, 0.25, 0.45].map((f) => f * SW), hx = [X, X + cols[0], X + cols[0] + cols[1]];
  const heads = ["What got held up", "What got in the way", "What changes"];
  heads.forEach((h, i) => doc.font("B").fontSize(9.5).fillColor(C.muted).text(h.toUpperCase(), hx[i], y, { width: cols[i] - 12, characterSpacing: 1 }));
  y += 16;
  const rowSize = sl.rows.length > 3 ? 11 : 13;
  for (const r of sl.rows) {
    doc.moveTo(X, y).lineTo(X + SW, y).strokeColor(C.rule).lineWidth(1).stroke();
    y += 7;
    const hs = [
      doc.font("R").fontSize(rowSize).heightOfString(r.held, { width: cols[0] - 12 }),
      doc.font("B").fontSize(rowSize).heightOfString(r.barrier, { width: cols[1] - 12 }),
      doc.font("B").fontSize(rowSize).heightOfString(r.change, { width: cols[2] - 12 }) + (r.fix ? doc.font("R").fontSize(rowSize - 1.5).heightOfString(r.fix, { width: cols[2] - 12 }) + 2 : 0),
    ];
    doc.font("R").fontSize(rowSize).fillColor(C.text).text(r.held, hx[0], y, { width: cols[0] - 12 });
    doc.font("B").fontSize(rowSize).fillColor(C.pink).text(r.barrier, hx[1], y, { width: cols[1] - 12 });
    doc.font("B").fontSize(rowSize).fillColor(C.deep).text(r.change, hx[2], y, { width: cols[2] - 12 });
    if (r.fix) doc.font("R").fontSize(rowSize - 1.5).fillColor(C.muted).text(r.fix, hx[2], doc.y + 2, { width: cols[2] - 12 });
    y += Math.max(...hs) + 8;
  }
  if (sl.move) {
    y = Math.max(y + 6, doc.y + 10);
    doc.save().roundedRect(X, y, SW, 1, 0).fill(C.rule).restore();
    doc.font("B").fontSize(8.5).fillColor(C.act).text("OUR FIRST MOVE", X, y + 10, { characterSpacing: 1 });
    doc.font("B").fontSize(16).fillColor(C.text).text("“" + sl.move + "”", X, doc.y + 4, { width: SW });
  }
  doc.font("R").fontSize(8).fillColor(C.muted).text([m.by, m.date].filter(Boolean).join(" · ") + "   Built on the Hyperadaptive Model for AI Integration. © 2026 Melissa M. Reeve, licensed CC BY 4.0.", X, PH - 34, { width: SW, lineBreak: false, height: 12, ellipsis: true });
}

export function renderMapPdf(m) {
  const withSlide = !!(m.slide && m.slide.line);
  // The slide is 13.33 x 7.5 inches (16:9), the size of a standard deck slide; the map pages stay Letter.
  const doc = new PDFDocument({ size: withSlide ? [960, 540] : "LETTER", margins: { top: 54, bottom: 60, left: 54, right: 54 }, info: { Title: "Your map: finding the ROI in AI", Author: "Hyperadaptive Solutions" } });
  doc.registerFont("R", join(ASSETS, "aileron-400.ttf"));
  doc.registerFont("B", join(ASSETS, "aileron-800.ttf"));
  if (withSlide) { boardSlide(doc, m); doc.options.size = "LETTER"; doc.addPage(); } // later pages default to Letter too
  const W = 612 - 108;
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
  if (m.book) { doc.moveDown(0.8); p("Your 30-minute debrief", { bold: true, size: 13 }); p("Book your 30-minute debrief", { link: m.book, color: C.act, size: 12 }); }
  doc.moveDown(2); p(foot, { color: C.muted, size: 8.5 });
  doc.end();
  return new Promise((res, rej) => { const parts = []; doc.on("data", (d) => parts.push(d)); doc.on("end", () => res(Buffer.concat(parts))); doc.on("error", rej); });
}
