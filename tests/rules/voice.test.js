// Phase 5 voice (R7). Written before the code. The script and the server pieces, without ElevenLabs.
const test = require('node:test'); const assert = require('node:assert/strict');
const { spawn } = require('node:child_process'); const path = require('node:path'); const fs = require('node:fs');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..', '..');
let V; test.before(async () => { V = await import(path.join(ROOT, 'src', 'server', 'voice', 'core.mjs')); });

test('a recording is stored under voice, model and text, so a new voice or model never replays an old one', () => {
  const k = V.keyFor('VOICE', 'eleven_v4', 'Hello there.');
  assert.match(k, /^VOICE\/eleven_v4\/[0-9a-f]{64}\.mp3$/);
  assert.equal(V.keyFor('VOICE', 'eleven_v4', 'Hello there.'), k, 'stable');
  assert.notEqual(V.keyFor('OTHER', 'eleven_v4', 'Hello there.'), k);
  assert.notEqual(V.keyFor('VOICE', 'eleven_v3', 'Hello there.'), k);
  assert.notEqual(V.keyFor('VOICE', 'eleven_v4', 'Hello there!'), k);
});
test('the text rule: whitespace folded, 1900 characters at most, nothing speakable means null', () => {
  assert.equal(V.cleanText('  Hello\n  there.  '), 'Hello there.');
  assert.equal(V.cleanText('x'.repeat(2500)).length, 1900);
  for (const v of ['', '   ', '…', null, 42, { text: 'x' }]) assert.equal(V.cleanText(v), null, JSON.stringify(v));
});
test('the defaults: Melissa\'s clone, v4 Turbo live (her pick, Dec 6), the studio model for recordings', () => {
  assert.equal(V.DEFAULT_VOICE, 'KuFcUre8cJvblz9CHKun');
  assert.equal(V.DEFAULT_LIVE_MODEL, 'eleven_v4_turbo');
  assert.equal(V.FALLBACK_MODEL, 'eleven_flash_v2_5', 'a failing live model retries on Flash');
  assert.ok(V.DEFAULT_STUDIO_MODEL.length > 0);
});
test('live speech is capped per run, per visitor and per day', () => {
  assert.deepEqual(V.ttsRules({ run: 'R', visitor: 'V' }).map(x => [x.key, x.limit, x.windowMin]), [['run:R', 150, 1440], ['visitor:V', 400, 60], ['all', 6000, 1440]]);
  assert.deepEqual(V.ttsRules({ run: 'R', visitor: null }).map(x => x.key), ['run:R', 'all']);
});
test('the record route takes 1 to 10 lines, deduplicated', () => {
  assert.deepEqual(V.parseRecord({ texts: ['A line.', ' A  line. ', 'B.'] }), { ok: true, texts: ['A line.', 'B.'] });
  for (const b of [{}, { texts: [] }, { texts: Array(11).fill('x') }, { texts: ['', '…'] }, null]) assert.equal(V.parseRecord(b).ok, false, JSON.stringify(b));
});
test('the ElevenLabs request carries the key in a header, never the URL', () => {
  const r = V.elevenRequest({ apiKey: 'sk_secret', voice: 'VID', model: 'eleven_flash_v2_5', text: 'Hi.', stream: true });
  assert.equal(r.url, 'https://api.elevenlabs.io/v1/text-to-speech/VID/stream?output_format=mp3_44100_128');
  assert.equal(r.init.headers['xi-api-key'], 'sk_secret'); assert.ok(!r.url.includes('sk_secret'));
  assert.deepEqual(JSON.parse(r.init.body), { text: 'Hi.', model_id: 'eleven_flash_v2_5' });
});

// ---------- public/roi/voice.js in a real browser, against a fake /api/tts ----------
function wav(seconds = 1.5) { // a quiet 440 Hz tone, 8 kHz mono 16-bit
  const n = Math.floor(8000 * seconds), b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(8000, 24); b.writeUInt32LE(16000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(2000 * Math.sin(2 * Math.PI * 440 * i / 8000)), 44 + i * 2);
  return b;
}
const SCRIPT = fs.readFileSync(path.join(ROOT, 'public', 'roi', 'voice.js'), 'utf8');
const MP3 = fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'tone.mp3')); // 1.5 s tone, the live format (22 kHz, 32 kbps)
async function page({ tts = 'ok', init } = {}) {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const p = await b.newPage(); const calls = [];
  if (init) await p.addInitScript(init);
  await p.route('http://roi.test/**', async r => {
    const u = new URL(r.request().url());
    if (u.pathname === '/') return r.fulfill({ contentType: 'text/html', body: '<!doctype html><script src="/roi/voice.js"></script><p>hi</p>' });
    if (u.pathname === '/roi/voice.js') return r.fulfill({ contentType: 'text/javascript', body: SCRIPT });
    if (u.pathname === '/api/tts' && r.request().method() === 'GET') return r.fulfill({ status: 204, body: '' }); // the page's warm-up, not a spoken line
    if (u.pathname === '/api/tts') { calls.push(JSON.parse(r.request().postData())); return tts === 'ok' ? r.fulfill({ contentType: 'audio/wav', body: wav() }) : tts === 'mp3' ? r.fulfill({ contentType: 'audio/mpeg', body: MP3 }) : r.fulfill({ status: 502, contentType: 'application/json', body: '{"error":"voice_unavailable"}' }); }
    return r.fulfill({ status: 404, body: '' });
  });
  await p.goto('http://roi.test/');
  const tts_ = () => p.evaluate(() => window.claude.use('tts').then(t => !!t));
  return { b, p, calls, hasTts: tts_ };
}
const speak = (p, t) => p.evaluate(t => window.claude.use('tts').then(x => x.speak(t)), t);
const log = p => p.evaluate(() => window.__voiceLog.map(x => ({ ...x })));

test('voice.js offers tts, and speaks a line through /api/tts', async () => {
  const { b, p, calls, hasTts } = await page();
  try {
    assert.equal(await hasTts(), true);
    await speak(p, 'Welcome to the room.');
    for (let i = 0; i < 30 && !(await log(p))[0]?.playing; i++) await p.waitForTimeout(100);
    const [e] = await log(p);
    assert.deepEqual(calls, [{ text: 'Welcome to the room.' }]);
    assert.equal(e.error, null); assert.ok(e.playing !== null && e.playing >= e.at, 'positive control: it played');
    assert.equal(await p.evaluate(() => window.__voiceAudioPlaying()), true);
    await p.evaluate(() => window.claude.use('tts').then(x => x.stop()));
    assert.equal(await p.evaluate(() => window.__voiceAudioPlaying()), false, 'stop() silences at once');
  } finally { await b.close(); }
});
test('an mp3 line streams (plays from the first chunk) and stops at once', async () => {
  const { b, p } = await page({ tts: 'mp3' });
  try {
    await speak(p, 'Streamed line.');
    for (let i = 0; i < 30 && !(await log(p))[0]?.playing; i++) await p.waitForTimeout(100);
    const [e] = await log(p);
    assert.equal(e.error, null); assert.ok(e.playing !== null, 'positive control: it played');
    assert.equal(await p.evaluate(() => window.__voiceAudioPlaying()), true);
    await p.evaluate(() => window.claude.use('tts').then(x => x.stop()));
    assert.equal(await p.evaluate(() => window.__voiceAudioPlaying()), false);
  } finally { await b.close(); }
});
test('a failed line is silent: no throw, no page error, logged as an error', async () => {
  const { b, p } = await page({ tts: 'fail' }); const errors = []; p.on('pageerror', e => errors.push(String(e)));
  try {
    await speak(p, 'This will fail.'); await p.waitForTimeout(300);
    const [e] = await log(p);
    assert.match(String(e.error), /502/); assert.equal(e.playing, null);
    assert.deepEqual(errors, []); assert.equal(await p.evaluate(() => window.__voiceAudioPlaying()), false);
  } finally { await b.close(); }
});
test('a new line replaces the one still loading or playing', async () => {
  const { b, p } = await page();
  try {
    await p.evaluate(() => window.claude.use('tts').then(x => { x.speak('First.'); return x.speak('Second.'); })); // the engine never waits for a line
    for (let i = 0; i < 30 && !(await log(p))[1]?.playing; i++) await p.waitForTimeout(100);
    const l = await log(p);
    assert.equal(l[0].playing, null, 'the first never played over the second'); assert.ok(l[1].playing !== null);
  } finally { await b.close(); }
});
test('dry mode logs lines without fetching audio (the recorder and the text-only walks)', async () => {
  const { b, p, calls } = await page({ init: () => { window.__voiceDry = true; } });
  try { await speak(p, 'Collected.'); await p.waitForTimeout(200); assert.equal((await log(p)).length, 1); assert.deepEqual(calls, []); } finally { await b.close(); }
});
test('a host that already provides window.claude (the E1 shim) is left alone', async () => {
  const { b, p, calls } = await page({ init: () => { window.claude = { use: () => Promise.resolve('host') }; } });
  try { assert.equal(await p.evaluate(() => window.claude.use('tts')), 'host'); assert.equal(await p.evaluate(() => window.__voiceLog), undefined); assert.deepEqual(calls, []); } finally { await b.close(); }
});

const FAKE_SR = () => {
  window.__srStarts = 0;
  window.SpeechRecognition = window.webkitSpeechRecognition = class { start() { window.__srStarts++; window.__sr = this; } stop() { setTimeout(() => this.onend && this.onend(), 10); } };
  window.__say = (t, final) => { const r = [{ transcript: t }]; r.isFinal = final; window.__sr.onresult({ resultIndex: 0, results: [r] }); };
};
test('the mic: browser dictation fills the answer through the engine\'s callbacks, and stops the voice first', async () => {
  const { b, p } = await page({ init: FAKE_SR });
  try {
    const out = await p.evaluate(async () => {
      const d = await window.claude.use('dictation'); const tts = await window.claude.use('tts'); const got = { partial: [], final: [], state: [] };
      d.onPartial(e => got.partial.push(e.text)); d.onFinal(e => got.final.push(e.text)); d.onState(e => got.state.push(e.state + ':' + e.reason));
      tts.speak('A long line.'); await d.start(); const playingAfterStart = window.__voiceAudioPlaying();
      window.__say('we gave', false); window.__say('we gave everyone licenses', true);
      const was = d.active(); await d.stop(); await new Promise(r => setTimeout(r, 50));
      return { got, was, now: d.active(), starts: window.__srStarts, playingAfterStart };
    });
    assert.equal(out.starts, 1); assert.equal(out.was, true); assert.equal(out.now, false);
    assert.deepEqual(out.got.final, [' we gave everyone licenses']); assert.equal(out.got.partial[0], 'we gave');
    assert.deepEqual(out.got.state, ['listening:null', 'idle:ended']);
    assert.equal(out.playingAfterStart, false, 'the voice stops when the mic opens');
  } finally { await b.close(); }
});
test('no speech recognition in the browser (Firefox): no mic, typing only', async () => {
  const { b, p } = await page({ init: () => { delete window.SpeechRecognition; delete window.webkitSpeechRecognition; window.SpeechRecognition = undefined; window.webkitSpeechRecognition = undefined; } });
  try { assert.equal(await p.evaluate(() => window.claude.use('dictation')), null); assert.ok(await p.evaluate(() => window.claude.use('tts').then(t => !!t)), 'positive control: tts still offered'); } finally { await b.close(); }
});
test('the mic: a refused microphone reports not_granted, so the engine hides the button', async () => {
  const { b, p } = await page({ init: FAKE_SR });
  try {
    const st = await p.evaluate(async () => { const d = await window.claude.use('dictation'); const s = []; d.onState(e => s.push(e.state + ':' + e.reason)); await d.start(); window.__sr.onerror({ error: 'not-allowed' }); return s; });
    assert.deepEqual(st, ['listening:null', 'idle:not_granted']);
  } finally { await b.close(); }
});

// ---------- the routes ----------
let base = process.env.BASE_URL, srv;
test.before(async () => {
  if (base) return;
  srv = spawn(path.join(ROOT, 'node_modules', '.bin', 'next'), ['start', '-p', '3111'], { cwd: ROOT, stdio: 'ignore', detached: true });
  base = 'http://localhost:3111';
  for (let i = 0; i < 60; i++) { try { await fetch(base + '/api/health'); return; } catch { await new Promise(r => setTimeout(r, 500)); } }
});
test.after(() => { if (srv) process.kill(-srv.pid); });
const H = { 'content-type': 'application/json', ...(process.env.BYPASS ? { 'x-vercel-protection-bypass': process.env.BYPASS } : {}) };
test('/api/tts speaks only inside a run, before any ElevenLabs call', async () => {
  assert.equal((await fetch(base + '/api/health', { headers: H })).status, 200, 'positive control: the server answers');
  const r = await fetch(base + '/api/tts', { method: 'POST', headers: H, body: JSON.stringify({ text: 'Hello.' }) });
  assert.equal(r.status, 401); assert.deepEqual(await r.json(), { error: 'no_session' });
});
test('the record route is admin only', async () => {
  const r = await fetch(base + '/api/admin/voice/record', { method: 'POST', headers: { ...H, 'x-admin-secret': 'wrong' }, body: JSON.stringify({ texts: ['Hello.'] }) });
  assert.equal(r.status, 403);
});
test('recorded lines come from a content-addressed URL; anything else is refused and never cached', async () => {
  assert.equal((await fetch(base + '/api/health', { headers: H })).status, 200, 'positive control: the server answers');
  for (const k of ['../../secret', 'KuFcUre8cJvblz9CHKun/eleven_v4/notahash.mp3', 'x/y/' + 'a'.repeat(64) + '.mp3']) {
    const r = await fetch(base + '/api/voice/' + k, { headers: H }); assert.equal(r.status, 404, k);
  }
  const missing = await fetch(base + '/api/voice/KuFcUre8cJvblz9CHKun/eleven_v4/' + 'a'.repeat(64) + '.mp3', { headers: H });
  assert.equal(missing.status, 404); assert.equal(missing.headers.get('cache-control'), 'no-store', 'a missing line is not cached, so a new recording shows up');
});
test('the warm-up: GET /api/tts answers 204 with nothing in it, and needs no run', async () => {
  const r = await fetch(base + '/api/tts', { headers: H });
  assert.equal(r.status, 204); assert.equal(await r.text(), '');
  assert.equal((await fetch(base + '/api/tts', { method: 'POST', headers: H, body: JSON.stringify({ text: 'Hello.' }) })).status, 401, 'positive control: speaking still needs a run');
});
