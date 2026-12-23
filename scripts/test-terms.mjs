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

// The Privacy Policy names every company the code sends things to (2026-12-22): a new provider in the code
// without a line in Legal.jsx fails here.
{
  const { readFileSync, readdirSync } = await import("node:fs");
  const legal = readFileSync(R + "src/pages/Legal.jsx", "utf8").replace(/\s+/g, " ");
  const fn = (n) => readFileSync(R + "functions/api/apps/6a8b5eb7787b8a4d6a18f662/functions/" + n, "utf8");
  const chat = fn("chatCompletion.js");
  if (/env\.AI\.run|@cf\/meta\/llama/.test(chat)) assert(/Cloudflare's own AI \(Workers AI\) writes the answer instead/.test(legal) && /\(or to Cloudflare's AI when Google's is busy\)/.test(legal) && /\(or to Cloudflare's AI, Workers AI, when Gemini is busy\)/.test(legal), "Privacy: the Workers AI backup is named (in short, prompts, Cloudflare, connected Google apps)");
  const css = ["src/components/public-type.css", "src/pages/landing-lux.css", "index.html"].map((p) => { try { return readFileSync(R + p, "utf8"); } catch { return ""; } }).join("\n");
  if (/fonts\.googleapis\.com|fonts\.gstatic\.com/.test(css)) assert(/load a font from Google Fonts, so your browser connects to Google/.test(legal), "Privacy: Google Fonts is named while the app loads a font from it");
  if (/generativelanguage\.googleapis\.com/.test(readFileSync(R + "functions/api/support-reply.js", "utf8"))) assert(/Emails to support are read by the AI \(Google's Gemini\)/.test(legal), "Privacy: the AI reading support emails is named");
  if (/scanPage|generativelanguage/.test(fn("file-check.js"))) assert(/Files you upload:.{0,300}the AI \(Google's Gemini\) looks at the rest/.test(legal), "Privacy: the AI check on uploads is named");
  const v1 = readdirSync(R + "functions/v1").filter((n) => n.endsWith(".js")).map((n) => readFileSync(R + "functions/v1/" + n, "utf8")).join("\n");
  assert(!/api\.meta\.ai|graph\.meta\.ai|MUSE_SPARK/.test(v1 + chat), "nothing is sent to Meta's AI (the Privacy Policy doesn't name Meta)");
  assert(!/Promo codes give a percentage off at checkout/.test(legal) && /Promo codes can give free credits/.test(legal), "Terms: promo codes can be free credits, not only a discount");
  assert(/can't be used to sign in or to make a new account again/.test(legal), "Terms: declining also blocks making a new account with that email");
}

// the Terms say what happens when they change (2026-12-22): everyone accepts in the app, "I don't agree" removes the
// account, and an account that doesn't accept within 30 days may be deleted (Monitor lists it; nothing is automatic).
{
  const { readFileSync } = await import("node:fs");
  const legal = readFileSync(new URL("../src/pages/Legal.jsx", import.meta.url), "utf8").replace(/\s+/g, " ");
  const gate = readFileSync(new URL("../src/components/TermsGate.jsx", import.meta.url), "utf8");
  assert(!/continuing to use it means you accept them/.test(legal), "the Terms don't say just using the app accepts changes (everyone is asked)");
  assert(/we ask everyone to accept the new version in the app, and you can't keep using Nebulux AI until you do/.test(legal), "the Terms say everyone is asked to accept changes in the app");
  assert(/An account that hasn't accepted within 30 days of being asked counts as inactive, and we may delete it and everything in it\./.test(legal), "the Terms say an account that doesn't accept within 30 days may be deleted");
  assert(/count as inactive and may be deleted\./.test(gate) && !/are deleted as inactive/.test(gate), "the popup says may be deleted (an admin decides; nothing is automatic)");
  const fn = readFileSync(new URL("../functions/api/apps/6a8b5eb7787b8a4d6a18f662/functions/accept-terms.js", import.meta.url), "utf8");
  assert(/export const GRACE_DAYS = 30;/.test(fn), "the 30 days in the Terms match GRACE_DAYS");
}

// After the free week (2026-12-22): published websites and games stay online; Pro-only features stop.
{
  const { readFileSync } = await import("node:fs");
  const legal = readFileSync(new URL("../src/pages/Legal.jsx", import.meta.url), "utf8").replace(/\s+/g, " ");
  assert(/Websites and games you published during the week stay online\./.test(legal) && /Pro-only features stop when the week ends, such as Galaxy, Space, Nebula and Nebulux Code\./.test(legal), "the Terms say what stays and what stops after the free week");
  const serve = readFileSync(new URL("../cloudflare-lib/published.js", import.meta.url), "utf8");
  assert(!/unpublish|take ?down/i.test(serve), "nothing takes published sites down when a plan ends (so 'stay online' is true)");
}

// QR codes are made on the device (2026-12-22): no page sends a site's address to an outside QR service, which the
// Privacy Policy doesn't name.
{
  const { readFileSync, readdirSync } = await import("node:fs");
  const walk = (d) => readdirSync(R + d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(d + "/" + e.name) : /\.(jsx?|mjs)$/.test(e.name) ? [d + "/" + e.name] : []));
  const hits = walk("src").filter((f) => /qrserver\.com|chart\.googleapis\.com\/chart|quickchart\.io\/qr|goqr\.me/.test(readFileSync(R + f, "utf8")));
  assert(hits.length === 0, "no outside QR code service in the app" + (hits.length ? ": " + hits.join(", ") : ""));
  const dash = readFileSync(R + "src/components/designer/SiteDashboard.jsx", "utf8");
  assert(/import QrDialog, \{ QrButton \} from "@\/components\/designer\/QrDialog";/.test(dash) && /<QrDialog url=\{qrUrl\}/.test(dash), "the website dashboard's QR button opens the on-device QR code");
}

// Copyright complaints (2026-12-22): how to send one, counter-notices and repeat infringers, and the tools the Terms
// rely on exist (the Report link's copyright reason; Monitor can take a page down and put it back).
{
  const { readFileSync } = await import("node:fs");
  const legal = readFileSync(R + "src/pages/Legal.jsx", "utf8").replace(/\s+/g, " ");
  assert(/<h2>Copyright complaints<\/h2>/.test(legal) && /under penalty of perjury, that you own the copyright or may act for its owner/.test(legal) && /counter-notice/.test(legal) && /We delete the accounts of people who repeatedly publish other people's work without permission\./.test(legal), "Terms: copyright complaints, counter-notices and repeat infringers");
  const reasons = readFileSync(R + "cloudflare-lib/reports.js", "utf8");
  assert(/copyright: "Copyright or impersonation"/.test(reasons) && /choose "Copyright or impersonation"/.test(legal), "the Report link has the copyright reason the Terms name");
  const admin = readFileSync(R + "functions/api/apps/6a8b5eb7787b8a4d6a18f662/functions/admin-reports.js", "utf8");
  assert(/"hide"\s+->/.test(admin) && /"unhide"\s+->/.test(admin), "Monitor can take a page down and put it back, as the Terms say");
}
