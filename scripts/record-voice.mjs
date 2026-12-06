// Phase 5: record the fixed lines in Melissa's voice, once.
// Walks every path on a live build with voice in dry mode (no audio), collects each spoken line,
// drops any line that carries the walker's own answers, and sends the rest to
// /api/admin/voice/record, which records only lines not already recorded.
//   ROI_URL=<deploy url, bypass query allowed> ROI_ADMIN_SECRET=... node scripts/record-voice.mjs [--dry]
// --dry: report how many lines and characters would be recorded, record nothing.
import { chromium } from "playwright";

const DRY = process.argv.includes("--dry");
const u = new URL(process.env.ROI_URL); const bypass = u.searchParams.get("x-vercel-protection-bypass");
const H = { "content-type": "application/json", "x-admin-secret": process.env.ROI_ADMIN_SECRET || "", ...(bypass ? { "x-vercel-protection-bypass": bypass } : {}) };
const post = async (p, b) => { const r = await fetch(u.origin + p, { method: "POST", headers: H, body: JSON.stringify(b) }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(p + " " + r.status + " " + JSON.stringify(j)); return j; };
const NAME = "Dana", EMAIL = "dana+voice@example.com";
const TYPED = ["We gave everyone a license and ran lunch and learns", "Use AI to draft it from last year", "Stand up an AI Council, owned by the COO"];

async function walk(browser, { level, mode, have, domain = 2 }) {
  const p = await browser.newPage({ viewport: { width: 1280, height: 860 } });
  await p.addInitScript(() => { window.__voiceDry = true; });
  const { codes } = await post("/api/admin/invites", { count: 1 });
  const url = u.toString().replace(/\/?(\?|$)/, "/$1"); await p.goto(url + (url.includes("?") ? "&" : "?") + "invite=" + codes[0]); await p.waitForTimeout(500);
  const vis = async s => (await p.locator(s).count()) > 0 && await p.locator(s).first().isVisible();
  let tagged = 0, picks = 0, typed = 0, sx = 0, idle = 0;
  for (let i = 0; i < 90; i++) {
    await p.waitForTimeout(250);
    const text = await p.evaluate(() => document.querySelector("main").innerText);
    if (await vis(".map")) { await p.waitForTimeout(800); break; }
    if (await vis("#firstpick")) { if (mode === "type") { await p.selectOption("#firstpick", { index: 1 }); await p.click("#controls .btn.primary"); } else await p.click("#controls .acts .lnk"); continue; }
    if (await vis(".fld input")) { for (const el of await p.locator(".fld input").all()) await el.fill((await el.getAttribute("type")) === "email" ? EMAIL : NAME); await p.click("#controls .btn.primary"); }
    else if (await vis(".sx")) { const k = { yes: 0, part: 1, no: 2 }[have[sx++] || "no"]; await p.locator("#controls .acts .btn").nth(k).click(); }
    else if (await vis("#field")) { typed++;
      if (mode === "type" && /Which structure do you stand up first|Why .+ first\?/.test(text)) { await p.fill("#field", TYPED[2]); await p.press("#field", "Enter"); }
      else if (mode === "type" && typed % 2 === 1) { await p.fill("#field", typed === 1 ? TYPED[0] : TYPED[1]); await p.press("#field", "Enter"); }
      else if (await vis("#controls > .btn.chk")) { await p.locator("#controls > .btn.chk").nth(typed % 3).click(); await p.click("#controls > .btn.primary"); }
      else await p.locator("#controls > .btn").nth(0).click(); }
    else if (await vis(".pk")) { await p.locator(".pk").nth(picks === 0 ? level - 1 : domain).click(); picks++; }
    else if (await vis(".stn.can")) { for (const s of ["#st0", "#st1", "#st4"]) await p.click(s); await p.click("#controls .btn.primary"); }
    else if (await vis("#controls.card > .btn")) {
      if (await vis("#controls.card > .btn.primary")) { if (tagged < 2) { await p.locator("#controls.card > .btn:not(.primary)").nth(tagged + 1).click(); tagged++; } else { tagged = 0; await p.click("#controls .btn.primary"); } }
      else await p.locator("#controls.card > .btn").first().click(); }
    else if (await vis("#controls .btn.primary")) await p.click("#controls .btn.primary");
    else if (await vis("#controls .btn")) await p.locator("#controls .btn").last().click();
    else if (++idle <= 120) { i--; continue; }
    else break;
    idle = 0;
  }
  const lines = await p.evaluate(() => (window.__voiceLog || []).map(x => x.text));
  await p.close(); return lines;
}

const browser = await chromium.launch();
const seen = new Set();
const walks = [
  // Both levels, all three processes one level down, and a spread of yes/partly/no on the structures.
  { level: 1, mode: "chip", have: ["no", "no", "no", "no"] },
  { level: 1, mode: "type", have: ["part", "yes", "part", "no"] },
  { level: 2, mode: "chip", have: ["yes", "part", "no", "no"], domain: 0 },
  { level: 2, mode: "chip", have: ["no", "no", "yes", "part"], domain: 1 },
  { level: 2, mode: "type", have: ["yes", "yes", "yes", "yes"], domain: 2 },
];
for (const w of walks) for (const t of await walk(browser, w)) seen.add(t.replace(/\s+/g, " ").trim());
await browser.close();
const mine = [NAME, EMAIL, ...TYPED];
const fixed = [...seen].filter(t => t && t !== "…" && !mine.some(m => t.includes(m)));
console.log(`record-voice: ${seen.size} distinct lines spoken, ${fixed.length} fixed, ${fixed.reduce((a, t) => a + t.length, 0)} characters`);
const tot = { recorded: 0, already: 0, failed: 0, chars: 0 }; let model = "";
for (let i = 0; i < fixed.length; i += 5) {
  const r = await post("/api/admin/voice/record", { texts: fixed.slice(i, i + 5), ...(DRY ? { dry: true } : {}) });
  for (const k of Object.keys(tot)) tot[k] += r[k]; model = r.model;
}
console.log(`record-voice (${DRY ? "dry run" : "recorded"}, ${model}): ${tot.recorded} new, ${tot.already} already recorded, ${tot.failed} failed, ${tot.chars} characters ${DRY ? "to record" : "sent to ElevenLabs"}`);
if (tot.failed) process.exit(1);
