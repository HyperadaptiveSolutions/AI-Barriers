import type { ReactNode } from "react";
import Script from "next/script";

export const metadata = { title: "Finding the ROI in AI" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <meta name="viewport" content="width=device-width,initial-scale=1" />
      </head>
      <body>
        {children}
        {/* Phase 5 voice. Must load before /roi/engine.js. Delete this line to remove voice. */}
        <Script src="/roi/voice.js" strategy="beforeInteractive" />
      </body>
    </html>
  );
}
