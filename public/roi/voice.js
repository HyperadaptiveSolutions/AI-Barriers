/* Phase 5 voice (R7). Gives the engine the "tts" capability it already asks for
 * (window.claude.use("tts") -> { speak, stop, onState }). Remove this file and its
 * <script> line in src/app/layout.tsx and the app runs exactly as before, in text.
 * Every failure is silent: the line stays on screen as text.
 * Test hooks: window.__voiceLog [{ text, at, playing, error }], window.__voiceAudioPlaying(). */
(function () {
  if (window.claude) return; // a host, or the E1 test shim, already provides the capabilities
  var log = (window.__voiceLog = []);
  var el = new Audio();
  el.preload = "auto";
  var seq = 0, ctrl = null, url = null, active = false;
  // iOS only lets a page play audio from an element first played inside a tap. Unlock it on the first one.
  var SILENT = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=";
  function unlock() {
    removeEventListener("pointerdown", unlock, true); removeEventListener("keydown", unlock, true);
    if (!active) { el.src = SILENT; var p = el.play(); if (p) p.catch(function () {}); }
  }
  addEventListener("pointerdown", unlock, true); addEventListener("keydown", unlock, true);
  el.addEventListener("ended", function () { active = false; });

  function stop() {
    seq++; active = false;
    if (ctrl) { try { ctrl.abort(); } catch (e) {} ctrl = null; }
    try { el.pause(); } catch (e) {}
    if (url) { URL.revokeObjectURL(url); url = null; }
    return Promise.resolve();
  }
  function speak(text) {
    stop();
    var my = seq, entry = { text: String(text), at: performance.now(), playing: null, error: null };
    log.push(entry);
    if (window.__voiceDry) return Promise.resolve(); // the recorder and the non-voice walks collect lines without audio
    ctrl = typeof AbortController === "function" ? new AbortController() : null;
    return fetch("/api/tts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: entry.text }), credentials: "same-origin", signal: ctrl ? ctrl.signal : undefined })
      .then(function (r) { if (!r.ok) throw new Error("tts " + r.status); return r.blob(); })
      .then(function (b) {
        if (my !== seq) return;
        url = URL.createObjectURL(b); el.src = url; active = true;
        el.addEventListener("playing", function () { if (my === seq && entry.playing === null) entry.playing = performance.now(); }, { once: true });
        return el.play();
      })
      .catch(function (e) { if (my === seq) { active = false; if (!(e && e.name === "AbortError")) entry.error = String((e && e.message) || e); } });
  }
  window.__voiceAudioPlaying = function () { return active && !el.paused && !el.ended; };
  var tts = { speak: speak, stop: stop, onState: function () {} };
  window.claude = { use: function (n) { return Promise.resolve(n === "tts" ? tts : null); } };
})();
