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
  const { LEGAL_UPDATED, LEGAL_REV, LEGAL_VERSION, LEGAL_HASH, LEGAL_UPDATED_TEXT } = await import(pathToFileURL(R + "cloudflare-lib/legalDate.js").href);
  const legal = readFileSync(R + "src/pages/Legal.jsx", "utf8").split("\r\n").join("\n");
  // the contact details on both pages count too: a new postal address or phone number is a change people get to see
  const co = await import(pathToFileURL(R + "src/lib/company.js").href);
  const hash = createHash("sha256").update([legal, co.CONTACT_EMAIL, co.CONTACT_PHONE, co.POSTAL_ADDRESS, co.DMCA_AGENT].join("\n")).digest("hex").slice(0, 16);
  if (process.argv.includes("--hash")) console.log("LEGAL_HASH for Legal.jsx as it is now:", hash);
  assert(
    hash === LEGAL_HASH,
    hash === LEGAL_HASH ? "the Terms' date was updated with the last change (fingerprint matches)" : `the Terms or Privacy Policy changed: set LEGAL_UPDATED in cloudflare-lib/legalDate.js to today (or add 1 to LEGAL_REV if it already is) and LEGAL_HASH to "${hash}", so everyone is asked to accept the new version`
  );
  assert(TERMS_VERSION === LEGAL_VERSION && /^\d{4}-\d\d-\d\d$/.test(LEGAL_UPDATED) && Number.isInteger(LEGAL_REV) && LEGAL_REV >= 1, "the agreement's version is the Terms' last-updated date");
  assert(LEGAL_VERSION === (LEGAL_REV > 1 ? `${LEGAL_UPDATED}.${LEGAL_REV}` : LEGAL_UPDATED), "a second change on the same day gets its own version, so people who accepted the first are asked again");
  assert(/const UPDATED = LEGAL_UPDATED_TEXT;/.test(legal) && /^[A-Z][a-z]+ \d{1,2}, \d{4}$/.test(LEGAL_UPDATED_TEXT), "the Terms page shows that same date");
  assert(STARTED === Date.parse(LEGAL_UPDATED + "T00:00:00Z"), "the 30 days before counting anyone inactive start from the new version");
  const gate = readFileSync(R + "src/components/TermsGate.jsx", "utf8");
  assert(/meta\.returning \? "We updated our Terms and Privacy Policy" : "Welcome to Nebulux AI"/.test(gate) && /`Updated \$\{/.test(gate), "people who accepted before see 'Updated'; new accounts see the welcome");
  assert(/FALLBACK_VERSION = LEGAL_VERSION;/.test(gate) && /need === LEGAL_VERSION \? LEGAL_UPDATED_TEXT : need/.test(gate), "the app's fallback version is the same one, and the popup shows its date");
  assert(!/LEGAL_|EXEMPT|@gmail/.test(readFileSync(R + "cloudflare-lib/legalDate.js", "utf8").replace(/export const LEGAL_\w+/g, "").replace(/LEGAL_(UPDATED|HASH|REV|VERSION)/g, "")), "the date file the app loads has no private details");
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
  // One wording everywhere (Vidish 2026-12-23): "Google Gemini, or Cloudflare's AI when Gemini is busy".
  const both = legal.split("Google Gemini, or Cloudflare's AI when Gemini is busy").length - 1;
  if (/env\.AI\.run|@cf\/meta\/llama/.test(chat)) assert(/Cloudflare's own AI \(Workers AI\) writes the answer instead/.test(legal) && both >= 7, `Privacy: the Workers AI backup is named wherever answers come from the AI (${both} places)`);
  assert(!/Google's is busy|Google is busy|Google's Gemini|servers to Google to|goes to Google to/.test(legal), "Privacy: no other wording for who writes the answers");
  const css = ["src/components/public-type.css", "src/pages/landing-lux.css", "index.html"].map((p) => { try { return readFileSync(R + p, "utf8"); } catch { return ""; } }).join("\n");
  if (/fonts\.googleapis\.com|fonts\.gstatic\.com/.test(css)) assert(/load a font from Google Fonts, so your browser connects to Google/.test(legal), "Privacy: Google Fonts is named while the app loads a font from it");
  assert(/shortAnswer\(/.test(readFileSync(R + "functions/api/support-reply.js", "utf8")) && /Emails to support are read by the AI \(Google Gemini, or Cloudflare's AI when Gemini is busy\)/.test(legal), "Privacy: the AI reading support emails is named");
  if (/scanPage|generativelanguage/.test(fn("file-check.js"))) assert(/Files you upload:.{0,300}the AI \(Google Gemini\) looks at the rest/.test(legal) && !/env\.AI\b/.test(fn("file-check.js")) && /only done by Gemini/.test(legal), "Privacy: the AI check on uploads is named, and it's only Gemini");
  const v1 = readdirSync(R + "functions/v1").filter((n) => n.endsWith(".js")).map((n) => readFileSync(R + "functions/v1/" + n, "utf8")).join("\n");
  assert(!/api\.meta\.ai|graph\.meta\.ai|MUSE_SPARK/.test(v1 + chat), "nothing is sent to Meta's AI (the Privacy Policy doesn't name Meta)");
  // Codes that gave free credits ended on 2026-10-08 (cloudflare-lib/promos.js): a code only takes a percentage off a plan.
  assert(!/free credits/i.test(legal) && /a promo code can take a percentage off a plan\. It never works on usage credits\./.test(legal), "Terms: promo codes only take a percentage off plans");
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

// The social side (2026-12-25): the numbers and promises in the Terms and Privacy Policy about usernames, friends,
// who's playing, comments, shared chats, leaderboards, bans and the free page counts are the ones in the code.
{
  const { readFileSync } = await import("node:fs");
  const src = (p) => readFileSync(R + p, "utf8");
  const legal = src("src/pages/Legal.jsx").replace(/\s+/g, " ");
  const fn = (n) => src("functions/api/apps/6a8b5eb7787b8a4d6a18f662/functions/" + n);
  const social = fn("social.js"), reviews = src("cloudflare-lib/reviews.js");
  const { BAN_BLOCK_DAYS } = await import(new URL("../cloudflare-lib/banblock.js", import.meta.url));
  const { BOARD_DAYS } = await import(new URL("../workers/nebulux-multiplayer/boards.js", import.meta.url));
  const { friendCode } = await import(new URL("../functions/api/apps/6a8b5eb7787b8a4d6a18f662/functions/social.js", import.meta.url));
  assert(/Until you pick a username, other people see "Player", "Anonymous" or no name, never the name from your email address or Google\./.test(legal) && /chosenName\(/.test(social) && /chosenName\(/.test(src("cloudflare-lib/shares.js")), "Privacy: a name isn't shown before a username is picked");
  assert(friendCode("abcdefgh-12345678").length === 8 && /the last 8 characters of their account ID/.test(legal), "Privacy: what a friend code is");
  assert(/LIMIT 30"/.test(social) && /usernames of up to 30 people playing it right now/.test(legal), "Privacy: how many players the list shows");
  assert(/HIDE_AT = 3\b/.test(reviews) && /A comment reported by three people is hidden until our team has looked at it/.test(legal), "Privacy: when a reported comment is hidden");
  // (The match server's next version also takes a name off after BOARD_DAYS away. The policy can promise that once it's deployed.)
  assert(/an account that's suspended, banned, removed or on hold here can't use Orbit either, or connect and use apps\. You can still disconnect your apps, and delete your account or your Orbit data\./.test(legal) && /action !== "disconnect"[\s\S]{0,160}accountBlocked/.test(readFileSync(new URL("../functions/v1/connect/index.js", import.meta.url), "utf8")), "Terms: a blocked account can't use Orbit or its connected apps either, and the server checks");
  assert(BOARD_DAYS === 60 && /A name can stay there until ten others do better, even after the account is deleted: write to us and we'll take it off sooner\./.test(legal), "Privacy: how long a name stays on Storm Strike's lists");
  assert(BAN_BLOCK_DAYS === 365 && /The same email address can't make a new account until the suspension would have ended or, after a ban, for 12 months, unless we lift it\./.test(legal) && /keeps the same email address from signing up again until the suspension would have ended or, after a ban, for 12 months\./.test(legal), "Terms and Privacy: deleting a blocked account doesn't end the block");
  assert(/We don't record who opens it\./.test(legal) && !/share_views/.test(fn("chat-share.js") + src("cloudflare-lib/shares.js")), "Privacy: who opens a shared chat isn't recorded");
  assert(/You can stop sharing at any time, in Settings → Privacy or on the shared chat's own page/.test(legal) && /<SharedChats \/>/.test(src("src/components/ClaudeSettings.jsx")) && /Stop sharing/.test(src("src/pages/SharedChat.jsx")), "Privacy: where to stop sharing a chat");
  assert(/ABOUT_MAX = 500\b/.test(src("src/lib/aboutMe.js")) && /Settings → Memory \(up to 500 characters\) is kept only in your browser/.test(legal), "Privacy: where 'About you' is kept");
  assert(/you aren't counted at all if your browser asks not to be tracked/.test(legal) && /doNotTrack/.test(src("src/lib/visits.js")), "Privacy: our own page counts respect 'do not track'");
  assert(/Settings → Security → Download my data/.test(legal) && /title="Download my data"/.test(src("src/components/settings/SecurityTab.jsx")) && /\["security", "Security", Lock\]/.test(src("src/components/ClaudeSettings.jsx")), "Privacy: Download my data is where it says");
  assert(/Settings → Account → Delete account/.test(legal) && /title="Delete account"/.test(src("src/components/ClaudeSettings.jsx")), "Privacy: deleting the account is where it says");
  assert(!/info\.picture/.test(src("cloudflare-lib/auth.js")) && /We don't keep your picture for your Nebulux AI account\./.test(legal), "Privacy: a Google picture isn't kept for the account");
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

// The numbers in the Terms are the ones the code uses, and every Nebulux policy agrees (Vidish 2026-12-23).
{
  const { readFileSync, existsSync } = await import("node:fs");
  const legal = readFileSync(R + "src/pages/Legal.jsx", "utf8").replace(/\s+/g, " ").replace(/<\/?strong>/g, "");
  const { POOL_LIMITS, limitsFor, SESSION_HOURS, WEEK_RESET, WEEK_TZ, AI_MULT, THINK_WEIGHT } = await import(pathToFileURL(R + "cloudflare-lib/creditSession.js").href);
  const n = (x) => x.toLocaleString("en-US");
  const { session, week } = POOL_LIMITS.free;
  assert(legal.includes(`${n(session)} tokens every ${SESSION_HOURS} hours, counted from your first message, and ${n(week)} tokens a week`), `Terms: the 5-hour limit (${n(session)} tokens) and the weekly limit (${n(week)}) are the code's`);
  assert(WEEK_RESET.weekday === 4 && WEEK_RESET.hour === 8 && WEEK_TZ === "America/Chicago" && /starts again every Thursday at 8:00 AM Central time/.test(legal), "Terms: when the week starts again");
  assert(["free", "pro", "team", "enterprise"].every((p) => limitsFor(p) === POOL_LIMITS.free) && /Right now the limits are the same on every plan\./.test(legal), "Terms: the limits are the same on every plan, as in the code");
  assert(legal.includes(`Galaxy counts ${AI_MULT.aiCode} times, Space ${AI_MULT.galaxy5} times and Nebula ${AI_MULT.space5} times`) && THINK_WEIGHT === 0.25 && /a quarter of its thinking/.test(legal), "Terms: how fast each AI uses the limits up");
  // Nebulux Orbit's plans, written the same way here as in Orbit's own Terms (its tests check them against its code).
  const ORBIT = { free: 50, starter: 150, expert: 400, tokens: 2000 };
  assert(legal.includes(`${ORBIT.free} credits every 5 hours on Orbit Free`) && legal.includes(`Orbit Starter (${ORBIT.starter} credits every 5 hours) and Orbit Expert (${ORBIT.expert} credits every 5 hours)`) && ORBIT.free * ORBIT.tokens === session && legal.includes(`one credit is ${n(ORBIT.tokens)} tokens of what the AI writes and thinks, so ${ORBIT.free} credits are the same ${n(session)} tokens`), "Terms: Orbit's plans, and that its 5-hour limit is the same number of tokens");
  assert(/Orbit has only a 5-hour limit, not a weekly one/.test(legal) && /Nebulux AI's plans \(Free, Pro, Team and Enterprise\) don't change Orbit's/.test(legal), "Terms: Orbit has no weekly limit, and which plans belong to which");
  const session_js = R + "../nebulux-orbit/backend/session.js"; // next to this project on the owner's PC
  if (existsSync(session_js)) {
    const s = readFileSync(session_js, "utf8");
    assert(s.includes(`export const SESSION_LIMIT = ${ORBIT.free};`) && s.includes(`{ free: SESSION_LIMIT, starter: ${ORBIT.starter}, expert: ${ORBIT.expert} }`) && s.includes(`export const TOKENS_PER_CREDIT = ${ORBIT.tokens};`) && s.includes("export const SESSION_HOURS = 5;"), "Orbit's own code has those numbers");
  }
  // Money that can't be delivered is refunded, everywhere it's written.
  const api = readFileSync(R + "src/pages/ApiPlatform.jsx", "utf8");
  assert(!/not refundable/i.test(legal + api) && /If we can't deliver an API balance you paid for, we refund the part you didn't get\./.test(legal) && /If we can't deliver a balance you paid for, we refund the part you didn't get\./.test(api) && api.split("{BALANCE_RULE}").length === 3, "an API balance that can't be delivered is refunded, in the Terms and both API agreements");
  // Orbit checks two connected apps on its own.
  assert(/Orbit checks them on its own, up to every 20 minutes, without being asked/.test(legal) && /An email alert keeps the email's sender and subject for 30 days/.test(legal) && /"Orbit can message me first"/.test(legal) && !/never sells what it reads|Nebulux reads them only when you ask/.test(legal), "Privacy: Orbit's own checks of Gmail and Google Calendar, and what an alert keeps");
  // Ownership, the same in all three Terms.
  assert(/You own what you make with Nebulux AI, .{0,80}as far as the law allows\. Some parts can belong to others/.test(legal) && /you can use them under their own licenses\./.test(legal), "Terms: people own what they make, except parts that belong to others");
  // Messages stay private in Orbit too.
  assert(/Monitor never shows anyone's messages\. Not your chats, not the messages you send the AI or its answers, in Nebulux AI or in Nebulux Orbit, and not your messages with friends\./.test(legal), "Privacy: Monitor never shows chats, in Nebulux AI or Orbit, or messages between friends");
}

// The 2026-12-25 re-test: names, prices, Monitor, connected apps, keeping times and rights are written down, and they
// are the ones in the code.
{
  const { readFileSync } = await import("node:fs");
  const src = (p) => readFileSync(R + p, "utf8");
  const page = src("src/pages/Legal.jsx").replace(/\s+/g, " ").replace(/\{" "\}/g, " ").replace(/ +/g, " ");
  const legal = page.replace(/<[^>]+>/g, "").replace(/ +/g, " ");
  const terms = legal.slice(legal.indexOf("export function Terms"), legal.indexOf("export function Privacy")), priv = legal.slice(legal.indexOf("export function Privacy"));
  const fn = (n) => src("functions/api/apps/6a8b5eb7787b8a4d6a18f662/functions/" + n);
  const { MONTHLY, yearlyTotal, ORBIT_PLANS } = await import(pathToFileURL(R + "cloudflare-lib/planPrices.js").href);
  const { siteLimit } = await import(pathToFileURL(R + "cloudflare-lib/publishLimits.js").href);
  const { TEAM_CAP } = await import(pathToFileURL(R + "cloudflare-lib/teams.js").href);
  const orbit = (id) => "$" + (ORBIT_PLANS[id].cents / 100).toFixed(2);
  assert(terms.includes(`Free: $0. Nebulux AI, our everyday AI, and up to ${siteLimit("free")} published websites.`) && terms.includes(`Pro: $${MONTHLY.pro} a month, or $${yearlyTotal(MONTHLY.pro)} a year.`) && terms.includes(`up to ${siteLimit("pro")} published websites.`) && terms.includes(`Team: $${MONTHLY.team} a month, or $${yearlyTotal(MONTHLY.team)} a year, for up to ${TEAM_CAP.team + 1} people.`) && siteLimit("team") === siteLimit("pro"), "Terms: every plan's name, price and number of websites is the code's");
  assert(terms.includes(`Orbit Free ($0), Orbit Starter (${orbit("orbit-starter")} a month) and Orbit Expert (${orbit("orbit-expert")} a month)`), "Terms: Orbit's plans and prices are the ones checkout would charge");
  assert(!/\bMax\b/.test(legal) && Object.keys(MONTHLY).join() === "pro,team", "no plan is named that doesn't exist");
  // Team
  assert(terms.includes(`up to ${TEAM_CAP.team} more`) && /only the owner pays/.test(terms) && /"line_items\[0\]\[quantity\]": "1"/.test(src("cloudflare-lib/stripe.js")) && /We don't email them: the plan works for them as soon as they sign in/.test(terms) && !/resend|sendEmail/i.test(fn("team-invite.js")), "Terms: how many people a Team has, who pays, and how they get in");
  // Stripe is the one payment company, and nothing goes there while payments are off
  const { PAYMENTS_ON } = await import(pathToFileURL(R + "cloudflare-lib/payments.js").href);
  assert(/Stripe — will take the payments and keep your card once payments open\./.test(priv) === !PAYMENTS_ON && !/payment providers?\b/i.test(legal), "the payment company has a name, and its line says payments aren't open while they aren't");
  // Monitor
  assert(/Monitor is the admin page our team uses/.test(terms) && /It never shows anyone's chats or messages\./.test(terms) && page.includes('<h2 id="team">What our team can see</h2>') && page.includes('to="/privacy#team"') && /"\/privacy#team"/.test(src("src/components/ClaudeSettings.jsx")) && /Monitor, our admin page, shows/.test(src("src/components/TermsGate.jsx")), "Monitor is explained in the Terms, the Privacy Policy, Settings and the user agreement");
  const { readdirSync } = await import("node:fs");
  const forAdmins = readdirSync(R + "functions/api/apps/6a8b5eb7787b8a4d6a18f662/functions").filter((n) => /^(admin|monitor)-/.test(n));
  assert(forAdmins.length >= 8 && forAdmins.every((n) => !/draft/i.test(fn(n))) && /Monitor doesn't show drafts you haven't published/.test(priv), "and it shows no unpublished drafts");
  // Connected apps: one section holds it all, and it's what the server does (test-apps-stay-private.mjs)
  const part = priv.slice(priv.indexOf("Connected apps This is everything about the apps you connect"), priv.indexOf("What our team can see Our team runs"));
  assert(part.length > 2000 && /only Cloudflare's AI \(Workers AI\), never Google Gemini/.test(part) && /we never sell it, never use it for ads and never use it to train AI models/.test(part) && /up to every 20 minutes/.test(part) && /no AI is used for it/.test(part) && /Your next three messages in that chat may be about it/.test(part) && /const APPS_NEAR = 6; \/\/ three questions/.test(src("src/lib/chatHistory.js")), "Privacy: everything about connected apps is in one place");
  assert(/Only Cloudflare's AI writes answers about your connected apps, never Google Gemini/.test(terms) && page.split('id="connected-apps"').length === 3 && /const cloudflareOnly = /.test(fn("chatCompletion.js")), "Terms: a section of its own, saying the same");
  assert(!/What's sent to Gemini is also covered|What it reads is sent with your question to Google Gemini/.test(legal), "nothing still says what's in an app goes to Gemini");
  // Keeping times
  const { NETWORK_WINDOW_DAYS } = await import(pathToFileURL(R + "cloudflare-lib/networks.js").href);
  const auth = src("cloudflare-lib/auth.js"), two = fn("two-step.js");
  assert(priv.includes("a device stays signed in for 60 days") && /SESSION_DAYS = 60;/.test(auth) && /for two-step verification for 90 days/.test(priv) && /REMEMBER_DAYS = 90;/.test(two) && /A sign-up code works for 15 minutes, a two-step code for 10 minutes and a password reset link for an hour\./.test(priv) && /sha\(code\), Date\.now\(\) \+ 15 \* 60 \* 1000/.test(auth) && /sha\(token\), Date\.now\(\) \+ 60 \* 60 \* 1000/.test(auth) && /expirationTtl: 600/.test(two) && NETWORK_WINDOW_DAYS === 30 && /came from the same internet address 30 days/.test(priv), "Privacy: how long sign-ins and codes last");
  assert(/latest 200 messages from our contact form and the latest 300 error reports/.test(priv) && /MAX_KEEP = 200;/.test(src("cloudflare-lib/contact.js")) && /OFFSET 300/.test(src("cloudflare-lib/errorlog.js")) && /latest 200 messages for each website/.test(priv) && /KEEP = 200;/.test(src("cloudflare-lib/inbox.js")) && /\]\.slice\(-6\)/.test(src("functions/v1/whatsapp.js")) && /your last six messages to Nebulux AI there and its answers/.test(priv), "Privacy: how much of the rest is kept");
  assert(/after a|for 12 months/.test(priv) && /until you delete them|while your account is open/.test(priv), "Privacy: and everything else stays while the account is open");
  // Rights, contact details and the floor under our liability
  assert(/Your rights Wherever you live/.test(priv) && /We answer within 30 days\./.test(priv) && /We never treat you worse for asking\./.test(priv), "Privacy: people's rights, and when we answer");
  assert(page.split("<Reach />").length === 3 && /<Phone \/>/.test(page) && !/CONTACT_EMAIL = "/.test(page), "both pages end with the same contact details, from src/lib/company.js");
  const { POSTAL_ADDRESS, DMCA_AGENT } = await import(pathToFileURL(R + "src/lib/company.js").href);
  assert((POSTAL_ADDRESS || /\{POSTAL_ADDRESS && /.test(page)) && (DMCA_AGENT || /\{DMCA_AGENT && /.test(page)), "an address or agent we don't have yet is left out, never made up");
  assert(/what you paid us in the 12 months before the claim, or 100 US dollars, whichever is more\./.test(terms), "Terms: our liability to someone who paid nothing isn't zero");
}
