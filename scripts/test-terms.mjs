// Offline test: the monthly user agreement and who counts as inactive (functions/.../accept-terms.js).
// Run: node scripts/test-terms.mjs
import { pathToFileURL, fileURLToPath } from "node:url";
const R = fileURLToPath(new URL("..", import.meta.url));
const assert = (c, m) => {
  if (!c) {
    console.error("FAIL", m);
    process.exitCode = 1;
  } else console.log("ok", m);
};
const { termsVersion, isOverdue, STARTED, TERMS_VERSION } = await import(pathToFileURL(R + "functions/api/apps/6a8b5eb7787b8a4d6a18f662/functions/accept-terms.js").href);
const D = 86400000;
assert(termsVersion() === TERMS_VERSION, "accepted once: the version doesn't change by itself each month");
assert(!isOverdue(null, STARTED - 400 * D, STARTED + 10 * D), "nobody is overdue in the first 30 days");
assert(isOverdue(null, STARTED - 400 * D, STARTED + 31 * D), "an old account that never accepted is overdue after 30 days");
assert(!isOverdue(null, STARTED + 20 * D, STARTED + 40 * D), "a new account gets 30 days from signing up");
const now = STARTED + 90 * D;
assert(!isOverdue({ version: TERMS_VERSION, at: new Date(now - 10 * D).toISOString() }, 0, now), "accepted 10 days ago: fine");
assert(!isOverdue({ version: TERMS_VERSION, at: new Date(now - 45 * D).toISOString() }, 0, now), "accepted once, long ago: still fine (not asked again)");
const { EXEMPT } = await import(pathToFileURL(R + "functions/api/apps/6a8b5eb7787b8a4d6a18f662/functions/accept-terms.js").href);
assert(EXEMPT.has("thebluedragonstriker@gmail.com") && EXEMPT.size === 3, "the owner's three accounts are known (never listed as inactive, can't remove themselves)");
assert(isOverdue({ version: "2026-09", at: new Date(STARTED).toISOString() }, 0, STARTED + 31 * D), "an older version accepted doesn't count once the new one's deadline passes");
// The server refuses to work for someone who hasn't accepted (skipping the popup gets nothing).
{
  const { termsAccepted, TERMS_VERSION: V } = await import(pathToFileURL(R + "cloudflare-lib/terms.js").href);
  const kv = (rec) => ({ get: async () => rec });
  assert(!(await termsAccepted(kv(null), { id: "u1", email: "kid@example.com" })), "not accepted: the AI and publishing refuse");
  assert(!(await termsAccepted(kv({ version: "2026-09" }), { id: "u1" })), "an older version isn't enough");
  assert(await termsAccepted(kv({ version: V }), { id: "u1" }), "accepted: works");
  assert(!(await termsAccepted(kv(null), { id: "a", role: "admin" })), "admins have to accept too");
  assert(!(await termsAccepted(kv(null), { id: "o", email: "thebluedragonstriker@gmail.com" })), "the owner's own accounts have to accept too");
  assert(await termsAccepted(kv({ version: V }), { id: "o", email: "thebluedragonstriker@gmail.com" }), "once the owner accepts, it works for them");
}

// Changing the Terms or Privacy Policy asks everyone again, saying it was updated; new accounts just
// get the welcome. The popup comes back on every visit until it's accepted (owner 2026-12-22).
{
  const { readFileSync } = await import("node:fs");
  const { createHash } = await import("node:crypto");
  const { LEGAL_UPDATED, LEGAL_HASH, LEGAL_UPDATED_TEXT } = await import(pathToFileURL(R + "cloudflare-lib/legalDate.js").href);
  const legal = readFileSync(R + "src/pages/Legal.jsx", "utf8").split("\r\n").join("\n");
  const hash = createHash("sha256").update(legal).digest("hex").slice(0, 16);
  if (process.argv.includes("--hash")) console.log("LEGAL_HASH for Legal.jsx as it is now:", hash);
  assert(
    hash === LEGAL_HASH,
    hash === LEGAL_HASH ? "the Terms' date was updated with the last change (fingerprint matches)" : `the Terms or Privacy Policy changed: set LEGAL_UPDATED in cloudflare-lib/legalDate.js to today and LEGAL_HASH to "${hash}", so everyone is asked to accept the new version`
  );
  assert(TERMS_VERSION === LEGAL_UPDATED && /^\d{4}-\d\d-\d\d$/.test(LEGAL_UPDATED), "the agreement's version is the Terms' last-updated date");
  assert(/const UPDATED = LEGAL_UPDATED_TEXT;/.test(legal) && /^[A-Z][a-z]+ \d{1,2}, \d{4}$/.test(LEGAL_UPDATED_TEXT), "the Terms page shows that same date");
  assert(STARTED === Date.parse(LEGAL_UPDATED + "T00:00:00Z"), "the 30 days before counting anyone inactive start from the new version");
  const gate = readFileSync(R + "src/components/TermsGate.jsx", "utf8");
  assert(/meta\.returning \? "We updated our Terms and Privacy Policy" : "Welcome to Nebulux AI"/.test(gate) && /`Updated \$\{/.test(gate), "people who accepted before see 'Updated'; new accounts see the welcome");
  assert(/FALLBACK_VERSION = LEGAL_UPDATED/.test(gate) && !/2026-10-21-privacy/.test(gate), "the app's fallback version is the same date");
  assert(!/LEGAL_|EXEMPT|@gmail/.test(readFileSync(R + "cloudflare-lib/legalDate.js", "utf8").replace(/export const LEGAL_\w+/g, "").replace(/LEGAL_(UPDATED|HASH)/g, "")), "the date file the app loads has no private details");
  // Only accepting closes it: no close button, Escape or clicking outside, and nothing is remembered until accepted.
  assert(!/onClose|Escape|aria-label="Close"/.test(gate) && /localStorage\.setItem\(seenKey\(user\.id, need\), "1"\)/.test(gate) && gate.indexOf("localStorage.setItem") > gate.indexOf("const accept = "), "it keeps coming back until it's accepted");
  assert(/root\.inert = true/.test(gate), "the app behind it can't be used while it's open");
}
