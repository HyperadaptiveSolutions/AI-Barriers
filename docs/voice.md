# Voice: decisions for phase 5

Recorded December 6, 2026. Phase 5 is not started. This file holds the decisions so the build starts from them.

## Voice
- **Provider:** ElevenLabs (Melissa's choice).
- **Voice:** Brian, "Deep, Resonant and Comforting". American, male. A built-in ElevenLabs voice, so it cannot be pulled from the library the way community voices can.
- **Voice ID:** `nPczCjzI2devNBz1zQrb` (ElevenLabs public voice page). Confirm in the app with "Copy voice ID" before the first build.
- **Chosen by ear** on December 6, 2026, after three rounds of samples on the AI Councils line. Round 3 finalists were George (British, built in), Odom (US, library), Grant (British, library), Arthur (British, library) and Brian.
- **Brief:** a male executive voice that articulate executives find credible. Calm, warm and not salesy.

## Approach: hybrid
- **Fixed lines** (all copy that doesn't change): pre-record as audio files with Eleven Multilingual v2, the highest-quality model. Ship them as static assets.
- **Lines built from answers** (the board story, the workflow lines): generate live with Eleven Flash v2.5 to meet J1, which requires speech within 1 second. Check Brian on Flash by ear before the build. Eleven v4 Turbo is a second low-latency option worth one A/B test.
- **Failure:** any error drops to text silently (R7). Typing is always available.

## Settings
- The samples used the ElevenLabs defaults for Brian: stability about 50%, similarity about 75%, style 0, speed 1.0, speaker boost on. These values were read off the sliders, not exported. Tune them by ear when recording, and write the final numbers here.

## Before recording (Melissa)
- **Commercial rights:** fixed lines must be recorded on a paid ElevenLabs plan. The account showed a 10,000-credit balance on December 6, 2026, which looks like the free tier. Free-tier audio carries no commercial license. Upgrade before recording anything that will ship. Nothing on the plan was changed.
- **API key:** the live lines need an ElevenLabs API key on the server only (R8: never behind `NEXT_PUBLIC_`). It was not created. Melissa creates it, or approves creating it, when phase 5 starts.
- **Open:** the speech input (mic) decision is unrelated to this one and still open.
