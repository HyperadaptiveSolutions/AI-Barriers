// Invite codes. Alphabet from terrain-read's cohortCode.ts (2026-12-05), minus the "0" it
// still contained despite its comment (caught by tests/rules/invites.test.js).
// Left out: 0/O, 1/I/L, 5/S, 8/B, so a code read off a phone or typed by hand cannot be mistaken.
import { randomInt } from "node:crypto";

export const ALPHABET = "ACDEFGHJKLMNPQRTUVWXYZ234679";
export const CODE_LENGTH = 6;
const ALLOWED = new Set(ALPHABET.split(""));

/** Trim and upper-case, so a code typed in lowercase works. */
export function normalizeCode(raw) {
  return typeof raw === "string" ? raw.trim().toUpperCase() : "";
}

export function isWellFormed(raw) {
  const s = normalizeCode(raw);
  if (s.length !== CODE_LENGTH) return false;
  for (const ch of s) if (!ALLOWED.has(ch)) return false;
  return true;
}

export function makeCode(rand = randomInt) {
  let out = "";
  for (let i = 0; i < CODE_LENGTH; i++) out += ALPHABET[rand(ALPHABET.length)];
  return out;
}
