/* Phase 5 voice (R7). Gives the engine the "tts" capability it already asks for
 * (window.claude.use("tts") -> { speak, stop, onState }). Remove this file and its
 * <script> line in src/app/layout.tsx and the app runs exactly as before, in text.
 * Every failure is silent: the line stays on screen as text. Also gives "dictation" (the mic) from the
 * browser's own speech recognition, where the browser has it.
 * Test hooks: window.__voiceLog [{ text, at, playing, error }], window.__voiceAudioPlaying(). */
(function () {
  if (window.claude) return; // a host, or the E1 test shim, already provides the capabilities
  var log = (window.__voiceLog = []);
  // Warm the two voice routes while the opening screen shows (it is silent by design), so the first
  // spoken line does not wait for a cold server. Fire and forget; a failure changes nothing.
  if (!window.__voiceDry && location.pathname === "/") {
    try { fetch("/api/tts", { method: "GET", credentials: "same-origin" }).catch(function () {}); fetch("/api/voice/warm", { credentials: "same-origin" }).catch(function () {}); } catch (e) {}
  }
  var el = new Audio();
  el.preload = "auto";
  var seq = 0, ctrl = null, url = null, active = false;
  // iOS only lets a page play audio from an element first played inside a tap. Unlock it on the first one.
  var SILENT = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=";
  // Carol (Dec 7): the first letter or two of a line got cut off. Speakers and headphones go to sleep
  // between lines and miss the start while they wake. A silent tone kept running from the first tap
  // holds the audio output open, so every line starts clean. A failure changes nothing.
  var keep = null;
  function keepAwake() {
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC || keep) return;
      keep = new AC();
      var g = keep.createGain(); g.gain.value = 0.0001; g.connect(keep.destination);
      var o = keep.createOscillator(); o.frequency.value = 20; o.connect(g); o.start();
      window.__voiceKeepAwake = function () { return keep && keep.state; };
    } catch (e) { keep = null; }
  }
  function unlock() {
    removeEventListener("pointerdown", unlock, true); removeEventListener("keydown", unlock, true);
    keepAwake();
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
  function stream(body, MS, my) {
    var ms = new MS(), reader = body.getReader();
    el.disableRemotePlayback = true; // ManagedMediaSource (iPhone) needs this
    url = URL.createObjectURL(ms); el.src = url; active = true;
    ms.addEventListener("sourceopen", function () {
      var sb = ms.addSourceBuffer("audio/mpeg");
      function pump() {
        if (my !== seq) { try { reader.cancel(); } catch (e) {} return; }
        reader.read().then(function (c) {
          if (my !== seq) return;
          if (c.done) { if (ms.readyState === "open") { try { ms.endOfStream(); } catch (e) {} } return; }
          sb.addEventListener("updateend", pump, { once: true });
          sb.appendBuffer(c.value);
        }).catch(function () {});
      }
      pump();
    }, { once: true });
    return el.play();
  }
  function speak(text) {
    stop();
    var my = seq, entry = { text: String(text), at: performance.now(), playing: null, error: null };
    log.push(entry);
    if (window.__voiceDry) return Promise.resolve(); // the recorder and the non-voice walks collect lines without audio
    ctrl = typeof AbortController === "function" ? new AbortController() : null;
    return fetch("/api/tts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: entry.text }), credentials: "same-origin", signal: ctrl ? ctrl.signal : undefined })
      .then(function (r) {
        entry.res = performance.now(); entry.source = r.headers.get("x-voice-source");
        if (!r.ok) throw new Error("tts " + r.status);
        if (my !== seq) { entry.replaced = true; return; }
        el.addEventListener("playing", function () { if (my === seq && entry.playing === null) entry.playing = performance.now(); }, { once: true });
        var MS = window.ManagedMediaSource || window.MediaSource;
        var mp3 = /audio\/mpeg/.test(r.headers.get("content-type") || "");
        // Stream: start playing on the first chunk instead of waiting for the whole line.
        if (mp3 && r.body && MS && MS.isTypeSupported && MS.isTypeSupported("audio/mpeg")) return stream(r.body, MS, my);
        return r.blob().then(function (b) { if (my !== seq) return; url = URL.createObjectURL(b); el.src = url; active = true; return el.play(); });
      })
      .catch(function (e) { if (my !== seq) entry.replaced = true; if (my === seq) { active = false; if (!(e && e.name === "AbortError")) entry.error = String((e && e.message) || e); } });
  }
  window.__voiceAudioPlaying = function () { return active && !el.paused && !el.ended; };
  var tts = { speak: speak, stop: stop, onState: function () {} };

  // Speech input (Melissa, Dec 6): the mic uses the browser's own dictation. No audio reaches our server.
  // Chrome on-device recognition is asked for where the browser offers it. Browsers without speech
  // recognition (Firefox) get no mic; typing always works.
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  var dictation = null;
  if (SR) {
    var rec = null, on = false, cb = { partial: function () {}, final: function () {}, state: function () {} };
    var setState = function (state, reason) { on = state !== "idle"; cb.state({ state: state, reason: reason || null }); };
    dictation = {
      active: function () { return on; },
      onPartial: function (f) { cb.partial = f; }, onFinal: function (f) { cb.final = f; }, onState: function (f) { cb.state = f; },
      start: function () {
        stop(); // never let the voice talk over the person
        try {
          rec = new SR(); rec.lang = "en-US"; rec.continuous = true; rec.interimResults = true;
          if ("processLocally" in rec) rec.processLocally = true;
          rec.onresult = function (ev) {
            var interim = "";
            for (var i = ev.resultIndex; i < ev.results.length; i++) {
              var t = ev.results[i][0].transcript;
              if (ev.results[i].isFinal) cb.final({ text: " " + t.trim() }); else interim += t;
            }
            cb.partial({ text: interim.trim() });
          };
          rec.onerror = function (ev) {
            var e = ev && ev.error;
            setState("idle", e === "not-allowed" || e === "service-not-allowed" ? "not_granted" : e === "audio-capture" || e === "language-not-supported" ? "unavailable" : "error");
          };
          rec.onend = function () { if (on) { cb.partial({ text: "" }); setState("idle", "ended"); } };
          rec.start(); setState("listening");
          return Promise.resolve();
        } catch (e) { setState("idle", "unavailable"); return Promise.reject({ code: "unavailable" }); }
      },
      stop: function () { try { if (rec) rec.stop(); } catch (e) {} return Promise.resolve(); },
    };
  }
  window.claude = { use: function (n) { return Promise.resolve(n === "tts" ? tts : n === "dictation" ? dictation : null); } };
})();
