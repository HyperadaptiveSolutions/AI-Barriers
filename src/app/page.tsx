import Script from "next/script";
import "@/roi/roi.css";
import "@/roi/landing.css";
import { MARKUP } from "@/roi/markup";

// Phase 1: the approved prototype (reference/prototype-v13.html), served as is.
// The markup renders on the server; the prototype's own script then runs in the
// browser and drives the screens, exactly as it did in v13. React does not
// re-render this markup after hydration, so the script owns it from then on.
// The test hooks the acceptance suite drives (#controls, .stn, #days,
// window.__roi.G()) come from v13 unchanged.
export default function Home() {
  return (
    <>
      <div style={{ display: "contents" }} dangerouslySetInnerHTML={{ __html: MARKUP }} />
      <Script src="/roi/engine.js" strategy="afterInteractive" />
    </>
  );
}
