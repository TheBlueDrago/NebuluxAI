// The user agreement's version and who has accepted it, shared by the agreement itself
// (functions/.../accept-terms.js) and the server parts that refuse to work until it's accepted
// (the AI and publishing), so skipping the popup with developer tools gets nothing.
//
// KV (PUBLISHED_HTML): terms:<userId> = { version, at }.

import { LEGAL_VERSION } from "./legalDate.js";

// The version is the Terms and Privacy Policy's "Last updated" date, with a number when they changed twice
// that day (legalDate.js): accepted once, it stays accepted until the Terms or Privacy Policy change, then
// everyone is asked again.
export const TERMS_VERSION = LEGAL_VERSION;
// The owner's own accounts: asked to accept like everyone (owner 2026-12-22), but never listed as inactive and can't remove themselves by declining.
export const EXEMPT = new Set(["thebluedragonstriker@gmail.com", "hiuhinarra@gmail.com", "narra.vidish@gmail.com"]);
export const exempt = (u) => EXEMPT.has(String((u && u.email) || "").trim().toLowerCase());

export const TERMS_MESSAGE = "Please accept the Nebulux AI user agreement first (reload the page to see it).";

// Everyone needs this version accepted, admins and the owner's own accounts too (owner 2026-12-22).
export async function termsAccepted(kv, user) {
  if (!user || !user.id) return false;
  if (!kv) return true;
  try {
    const rec = await kv.get(`terms:${user.id}`, "json");
    return !!rec && rec.version === TERMS_VERSION;
  } catch {
    return true; // storage trouble shouldn't take the whole site down
  }
}
