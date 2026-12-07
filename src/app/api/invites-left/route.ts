import { invitesLeft } from "@/server/invites/core.mjs";
import { store } from "@/server/invites/store";
import { json } from "@/server/http";

export const dynamic = "force-dynamic";

// The landing page counter: 25 minus codes tagged First 25 when issued. Public, no detail beyond the number.
// Any failure gives { left: null } and the page drops the number.
// open: false once December 18 has passed in Denver (the first group closes that day).
const CLOSES = Date.parse("2026-12-19T07:00:00.000Z");
export async function GET() {
  const open = Date.now() < CLOSES;
  try {
    const left = await invitesLeft(store());
    return json({ left, open }, 200, { "cache-control": "public, max-age=30" });
  } catch {
    return json({ left: null, open });
  }
}
