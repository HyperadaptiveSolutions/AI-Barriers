// R5 invite gate rules, against the in-memory store. The same core runs in the routes.
const test = require("node:test");
const assert = require("node:assert/strict");
const DAY = 24 * 60 * 60 * 1000;
const T0 = Date.parse("2027-01-10T15:00:00Z");
let C, K, M;
test.before(async () => {
  C = await import("../../src/server/invites/core.mjs");
  K = await import("../../src/server/invites/code.mjs");
  M = await import("../../src/server/invites/memory-store.mjs");
});
const seed = async (s, now = T0) => (await C.issueCodes(s, 1, now)).codes[0];
const finish = (s, code, run, now = T0) => C.completeRun(s, { runId: run, code, firstName: "Dana", email: "dana@example.com" }, now);

test("codes use the restricted alphabet: no O, 0, I or 1", () => {
  for (const ch of "O0I1") assert.ok(!K.ALPHABET.includes(ch), ch);
  for (let i = 0; i < 200; i++) assert.ok(K.isWellFormed(K.makeCode()));
});

test("a code typed in lowercase works", async () => {
  const s = M.memoryStore(); const code = await seed(s);
  assert.notEqual(code, code.toLowerCase(), "positive control: code has letters");
  const r = await C.startRun(s, "  " + code.toLowerCase() + " ", T0);
  assert.equal(r.ok, true); assert.equal(r.code, code);
});

test("no code, a malformed code or an unknown code is refused", async () => {
  const s = M.memoryStore(); await seed(s);
  assert.deepEqual(await C.startRun(s, "", T0), { ok: false, reason: "invalid" });
  assert.deepEqual(await C.startRun(s, "OOOOOO", T0), { ok: false, reason: "invalid" });
  assert.deepEqual(await C.startRun(s, "ACDEFG", T0), { ok: false, reason: "unknown" });
});

test("starting a run does not spend the code; an abandoned run leaves it usable", async () => {
  const s = M.memoryStore(); const code = await seed(s);
  assert.equal((await C.startRun(s, code, T0)).ok, true);
  assert.equal((await C.startRun(s, code, T0 + DAY)).ok, true);
  assert.equal(s._dump().invites.get(code).spent_at, null);
});

test("reaching the map spends the code; it is refused after that", async () => {
  const s = M.memoryStore(); const code = await seed(s);
  const run = (await C.startRun(s, code, T0)).runId;
  assert.equal((await finish(s, code, run)).ok, true);
  assert.deepEqual(await C.startRun(s, code, T0), { ok: false, reason: "spent" });
  assert.deepEqual(await finish(s, code, run), { ok: false, reason: "spent" });
});

test("reaching the map issues exactly two new codes, owned by that person, unspent", async () => {
  const s = M.memoryStore(); const code = await seed(s);
  const r = await finish(s, code, (await C.startRun(s, code, T0)).runId);
  assert.equal(r.codes.length, 2); assert.notEqual(r.codes[0], r.codes[1]);
  for (const c of r.codes) { const inv = s._dump().invites.get(c); assert.equal(inv.owner, r.personId); assert.equal(inv.spent_at, null); assert.equal((await C.startRun(s, c, T0)).ok, true); }
  const owned = [...s._dump().invites.values()].filter((i) => i.owner === r.personId);
  assert.equal(owned.length, 2);
});

test("a code expires 14 days after it is issued", async () => {
  const s = M.memoryStore(); const code = await seed(s, T0);
  assert.equal((await C.startRun(s, code, T0 + 14 * DAY - 1000)).ok, true);
  assert.deepEqual(await C.startRun(s, code, T0 + 14 * DAY), { ok: false, reason: "expired" });
  assert.deepEqual(await finish(s, code, null, T0 + 15 * DAY), { ok: false, reason: "expired" });
});

test("every run records who invited whom", async () => {
  const s = M.memoryStore(); const code = await seed(s);
  const a = await finish(s, code, (await C.startRun(s, code, T0)).runId);
  const start = await C.startRun(s, a.codes[0], T0);
  const b = await finish(s, a.codes[0], start.runId);
  const { people, runs } = s._dump();
  assert.equal(people.get(a.personId).invited_by, null, "the first batch has no inviter");
  assert.equal(people.get(b.personId).invited_by, a.personId);
  assert.equal(people.get(b.personId).invite_code, a.codes[0]);
  const run = runs.get(start.runId);
  assert.equal(run.invited_by, a.personId); assert.equal(run.person_id, b.personId); assert.ok(run.completed_at);
});

test("the inviter's name shows only after they said yes", async () => {
  const s = M.memoryStore(); const code = await seed(s);
  const a = await finish(s, code, (await C.startRun(s, code, T0)).runId);
  assert.equal((await C.startRun(s, a.codes[0], T0)).inviter, null, "default is no name");
  await C.setShowName(s, a.personId, true);
  assert.equal((await C.startRun(s, a.codes[0], T0)).inviter, "Dana");
  await C.setShowName(s, a.personId, false);
  assert.equal((await C.startRun(s, a.codes[1], T0)).inviter, null);
  assert.equal((await C.setShowName(s, a.personId, "yes")).ok, false);
});

test("completing needs a first name and a real email, and spends nothing when refused", async () => {
  const s = M.memoryStore(); const code = await seed(s);
  assert.equal((await C.completeRun(s, { code, firstName: " ", email: "a@b.co" }, T0)).reason, "first_name");
  assert.equal((await C.completeRun(s, { code, firstName: "Dana", email: "nope" }, T0)).reason, "email");
  assert.equal(s._dump().invites.get(code).spent_at, null);
});

test("a clash with an existing code is redrawn, never reused", async () => {
  const s = M.memoryStore(); const code = await seed(s);
  let n = 0; const fixed = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  const taken = (await C.issueCodes(s, 1, T0, () => 0)).codes[0]; // "AAAAAA"-style code now exists
  const rand = (m) => (n < 12 ? (n++, fixed[0]) : Math.floor(Math.random() * m));
  const r = await C.completeRun(s, { code, firstName: "Dana", email: "d@x.co" }, T0, rand);
  assert.equal(r.ok, true); assert.ok(!r.codes.includes(taken));
});

test("the waitlist takes a valid email and refuses anything else", async () => {
  const s = M.memoryStore();
  assert.equal((await C.joinWaitlist(s, "x")).ok, false);
  assert.equal((await C.joinWaitlist(s, "lee@co.com")).ok, true);
  assert.equal(s._dump().waitlist.length, 1);
});

test("guessing is limited: 20 refused codes from one visitor in 15 minutes locks them out, then it lifts", async () => {
  const s = M.memoryStore(); const good = await seed(s);
  for (let i = 0; i < C.GUESS_LIMIT; i++) assert.equal((await C.guardedStart(s, "ACDEFG", "v1", T0 + i)).reason, "unknown");
  assert.deepEqual(await C.guardedStart(s, good, "v1", T0 + 100), { ok: false, reason: "too_many" }, "even a good code is refused while locked");
  assert.equal((await C.guardedStart(s, good, "v2", T0 + 100)).ok, true, "positive control: another visitor is not affected");
  assert.equal((await C.guardedStart(s, good, "v1", T0 + 16 * 60 * 1000)).ok, true, "the lock lifts after the window");
});

// Melissa asked for one reusable developer code for testing (Dec 6). It works for any number of runs,
// never expires, and only where dev codes are allowed (previews and local, never production).
const devInvite = (code) => ({ code, owner: null, issued_at: new Date(T0).toISOString(), expires_at: "2099-12-31T00:00:00.000Z", spent_at: null, spent_by: null, dev: true });
test("the developer code works for run after run and is never spent", async () => {
  const s = M.memoryStore(); await s.insertInvites([devInvite("DEVQ7M")]);
  for (let i = 0; i < 3; i++) {
    const r = await C.startRun(s, "devq7m", T0 + i * 40 * DAY, { allowDev: true }); assert.equal(r.ok, true, "start " + i);
    const f = await C.completeRun(s, { runId: r.runId, code: "DEVQ7M", firstName: "Dana", email: "dana@example.com" }, T0 + i * 40 * DAY, undefined, { allowDev: true });
    assert.equal(f.ok, true, "finish " + i); assert.equal(f.codes.length, 2, "each run still issues two codes");
  }
  assert.equal((await s.getInvite("DEVQ7M")).spent_at, null);
});
test("the developer code is refused where dev codes are off (production)", async () => {
  const s = M.memoryStore(); await s.insertInvites([devInvite("DEVQ7M")]);
  assert.equal((await C.startRun(s, "DEVQ7M", T0, { allowDev: true })).ok, true, "positive control: it works where allowed");
  assert.deepEqual(await C.startRun(s, "DEVQ7M", T0), { ok: false, reason: "unknown" });
  const f = await C.completeRun(s, { runId: null, code: "DEVQ7M", firstName: "Dana", email: "dana@example.com" }, T0);
  assert.deepEqual(f, { ok: false, reason: "unknown" });
});
test("an ordinary code is still spent after one run, even where dev codes are on", async () => {
  const s = M.memoryStore(); const code = await seed(s);
  const r = await C.startRun(s, code, T0, { allowDev: true }); assert.equal(r.ok, true);
  assert.equal((await C.completeRun(s, { runId: r.runId, code, firstName: "Dana", email: "dana@example.com" }, T0, undefined, { allowDev: true })).ok, true);
  assert.deepEqual(await C.startRun(s, code, T0, { allowDev: true }), { ok: false, reason: "spent" });
});

// ---- H9 to H14 as pure logic: partner attribution (R5 addition, Melissa, Dec 6). The live checks are in the acceptance suite.
const PT = { slug: "acme-advisors", name: "Acme Advisors" };
const partnered = async () => { const s = M.memoryStore(); assert.equal((await C.addPartner(s, PT, T0)).ok, true); return s; };
const batchOf = (s, count = 2, partner = PT.slug) => C.issuePartnerBatch(s, { partner, session: "Acme Jan 14", count }, T0);

test("H9 a partner batch is N unspent codes, tagged, at hop 0, no owner, 14 days", async () => {
  const s = await partnered(); const r = await batchOf(s, 5);
  assert.equal(r.ok, true); assert.equal(r.codes.length, 5); assert.equal(new Set(r.codes).size, 5);
  for (const c of r.codes) {
    const i = s._dump().invites.get(c); assert.ok(K.isWellFormed(c));
    assert.equal(i.source_partner, PT.slug); assert.equal(i.partner_hop, 0); assert.equal(i.session_label, "Acme Jan 14");
    assert.equal(i.owner, null); assert.equal(i.spent_at, null); assert.equal(Date.parse(i.expires_at) - Date.parse(i.issued_at), 14 * DAY);
  }
  assert.equal(s._dump().invites.size, 5, "exactly N codes, nothing else");
});
test("H10 a batch is refused for an unknown partner, a bad count or a missing session label", async () => {
  const s = await partnered();
  assert.equal((await batchOf(s, 1)).ok, true, "positive control"); assert.equal((await batchOf(s, 12)).ok, true, "positive control: 12");
  assert.deepEqual(await batchOf(s, 1, "nobody"), { ok: false, reason: "partner" });
  for (const n of [0, 13, -1, 2.5, "3", null]) assert.deepEqual(await batchOf(s, n), { ok: false, reason: "count" }, String(n));
  for (const session of ["", "  ", "x".repeat(81), 7, null]) assert.deepEqual(await C.issuePartnerBatch(s, { partner: PT.slug, session, count: 1 }, T0), { ok: false, reason: "session" }, String(session));
  assert.equal(s._dump().invites.size, 13, "refused batches create nothing");
});
test("partners: lowercase slug and a name are required, and a slug is added once", async () => {
  const s = M.memoryStore();
  for (const slug of ["Acme", "a", "acme advisors", "-acme", "x".repeat(41), "acme_1"]) assert.deepEqual(await C.addPartner(s, { slug, name: "Acme" }, T0), { ok: false, reason: "slug" }, slug);
  assert.deepEqual(await C.addPartner(s, { slug: "acme", name: " " }, T0), { ok: false, reason: "name" });
  assert.equal((await C.addPartner(s, { slug: "acme-2", name: "Acme" }, T0)).ok, true);
  assert.deepEqual(await C.addPartner(s, { slug: "acme-2", name: "Other" }, T0), { ok: false, reason: "exists" });
});
test("H12 finishing on a hop-0 code issues two codes with the same partner at hop 1", async () => {
  const s = await partnered(); const [code] = (await batchOf(s, 1)).codes;
  const a = await finish(s, code, (await C.startRun(s, code, T0)).runId); assert.equal(a.ok, true);
  for (const c of a.codes) { const i = s._dump().invites.get(c); assert.equal(i.owner, a.personId, "positive control: the new code"); assert.equal(i.source_partner, PT.slug); assert.equal(i.partner_hop, 1); }
});
test("H13 finishing on a hop-1 code issues two ordinary codes; an ordinary code's codes stay ordinary", async () => {
  const s = await partnered(); const [code] = (await batchOf(s, 1)).codes;
  const a = await finish(s, code, (await C.startRun(s, code, T0)).runId);
  const b = await finish(s, a.codes[0], (await C.startRun(s, a.codes[0], T0)).runId); assert.equal(b.ok, true);
  const c = await finish(s, b.codes[0], (await C.startRun(s, b.codes[0], T0)).runId); assert.equal(c.ok, true);
  for (const x of [...b.codes, ...c.codes]) { const i = s._dump().invites.get(x); assert.ok(i.owner, "positive control"); assert.equal(i.source_partner, null); assert.equal(i.partner_hop, null); assert.equal(i.session_label, null); }
});
test("H11 the run's partner, for the lead row: the tag at hop 0 and hop 1, null otherwise", async () => {
  const s = await partnered(); const [code] = (await batchOf(s, 1)).codes; const plain = await seed(s);
  assert.equal(await C.partnerOf(s, code), PT.slug);
  const a = await finish(s, code, (await C.startRun(s, code, T0)).runId);
  assert.equal(await C.partnerOf(s, code), PT.slug, "still known after the code is spent");
  assert.equal(await C.partnerOf(s, a.codes[0]), PT.slug, "hop 1");
  const b = await finish(s, a.codes[0], (await C.startRun(s, a.codes[0], T0)).runId);
  assert.equal(await C.partnerOf(s, b.codes[0]), null, "hop 2 is ordinary");
  assert.equal(await C.partnerOf(s, plain), null);
});
test("H14 a batch code has no inviter", async () => {
  const s = await partnered(); const [code] = (await batchOf(s, 1)).codes;
  const r = await C.startRun(s, code, T0); assert.equal(r.ok, true); assert.equal(r.inviter, null);
});
test("H15 nothing the participant's browser gets back names the partner", async () => {
  const s = await partnered(); const [code] = (await batchOf(s, 1)).codes;
  const st = await C.startRun(s, code, T0); const f = await finish(s, code, st.runId);
  const out = JSON.stringify({ inviter: st.inviter, ok: st.ok }) + JSON.stringify(f);
  assert.ok(out.includes(f.codes[0]), "positive control: the reply carries the new codes");
  for (const x of [PT.slug, PT.name, "Acme Jan 14", "partner", "session_label"]) assert.ok(!out.includes(x), x);
});
