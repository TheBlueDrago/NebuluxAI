// When the Terms of Service and Privacy Policy (src/pages/Legal.jsx) last changed. This is also the
// user agreement's version (cloudflare-lib/terms.js): when it changes, everyone who accepted an older
// one is asked again, and the agreement says it was updated (owner 2026-12-22). Brand-new accounts just
// see the welcome. LEGAL_HASH is the fingerprint of Legal.jsx and the contact details in src/lib/company.js: scripts/test-terms.mjs fails when the page
// changes without a new date here, so a change can't go out without asking people again.
// To change the Terms or Privacy Policy: edit Legal.jsx, set LEGAL_UPDATED to today and LEGAL_REV to 1 (or, if
// LEGAL_UPDATED is already today, add 1 to LEGAL_REV: people who accepted the earlier one are asked again), then
// run "node scripts/test-terms.mjs --hash" and paste the hash it prints into LEGAL_HASH.
// (No owner emails or other private details here: the app's browser code imports this file.)
export const LEGAL_UPDATED = "2026-12-26";
export const LEGAL_REV = 2;
export const LEGAL_VERSION = LEGAL_REV > 1 ? LEGAL_UPDATED + "." + LEGAL_REV : LEGAL_UPDATED;
export const LEGAL_HASH = "aea1734bde554b3e";
export const LEGAL_UPDATED_TEXT = new Date(LEGAL_UPDATED + "T12:00:00Z").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
