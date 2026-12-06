# Voice (phase 5)

Updated December 6, 2026. Supersedes the Brian decision recorded earlier on branch claude/project-thread-gorbdc.

## Voice
- **Provider:** ElevenLabs.
- **Voice:** Melissa's own clone, "Melissa Clone". Voice ID `KuFcUre8cJvblz9CHKun` (cloned, en-american). Melissa chose it on December 6, replacing Brian.
- She found it sounded best on ElevenLabs' more advanced model, set up as narration for an interactive website.
- Flip without a deploy: `VOICE_ID` in Vercel.

## Approach: hybrid (R7)
- **Fixed lines:** recorded once with the studio model (default `eleven_v4`; flip with `VOICE_STUDIO_MODEL`). They are stored in the private Supabase Storage bucket `voice`, under voice/model/sha256(text). A new voice, model or wording records afresh. Old files are never replayed.
- **Lines built from answers:** spoken live with `eleven_v4_turbo` (Melissa, Dec 6: Flash sounded too different from the recorded lines; flip with `VOICE_LIVE_MODEL`). They are never stored. If the live model fails, the line retries once on `eleven_flash_v2_5`.
- **Recording:** `scripts/record-voice.mjs` walks five paths (both levels, all three processes, typed and chip answers) with voice in dry mode. It keeps every spoken line that carries none of the walker's own answers and sends them to `/api/admin/voice/record`, which records only the missing ones. CI runs it on every preview deploy, so changed copy gets recorded automatically. First run: 60 lines, about 13,800 characters.
- **Failure:** any error, a missing `ELEVENLABS_API_KEY` included, leaves the line as text with nothing shown (R7). The key is deliberately not a build requirement.
- **Spend limits on live speech:** 150 lines per run per day, 400 per visitor per hour, 6,000 per day for the app. Over a limit, the line stays text.
- **CI spend:** only J1 and J2 fetch audio. Every other walk runs voice in dry mode.
- **Remove voice:** delete `public/roi/voice.js` and its script line in `src/app/layout.tsx`. The flow does not change.

## Known limits
- Browsers block sound before the first tap or click, so the opening screen is silent until they press Start. After that, every screen speaks.
- On iPhone, the first tap unlocks the audio element.

## Speech input (mic)
- **Melissa, Dec 6: a mic button with local dictation.** `voice.js` gives the engine a `dictation` capability built on the browser's own speech recognition (Chrome, Edge, Safari). It asks for on-device recognition where the browser offers it. No audio reaches our server or ElevenLabs.
- Tradeoff to know: where the browser cannot recognize on the device, Chrome sends the audio to Google and Safari to Apple for transcription. Firefox has no speech recognition, so it shows no mic.
- The mic stops the voice before it listens. A refused microphone hides the button. Typing always works.
- J3 drives the live page with a stand-in for the browser's recognizer, because CI has no microphone.

## Open, for Melissa's ear
- Studio model: `eleven_v4`, confirmed by Melissa on Dec 6.
- Live lines on `eleven_v4_turbo` (switched from Flash on Dec 6). Her ear decides whether it matches the recorded lines.
- Voice settings (stability, similarity, style). The defaults are in use until she tunes them by ear.
