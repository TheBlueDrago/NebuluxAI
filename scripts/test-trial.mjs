// Offline test: the free week of Pro for new accounts (cloudflare-lib/offers.js, trials.js, credits.js)
// and Monitor's plan rule (admin-grant: free, trial and granted plans can be changed, bought ones can't).
// Run: node scripts/test-trial.mjs
import { DatabaseSync } from "node:sqlite";
import { offerFor, TRIAL_WORDS, DISCOUNT_ON, OFFER_START } from "../cloudflare-lib/offers.js";
import { claimTrial, trialEmail, trialAccountGone, expireTrials, TRIAL_KEEP_DAYS } from "../cloudflare-lib/trials.js";
import { basePlanOf } from "../cloudflare-lib/credits.js";
import { create, getRow, query } from "../cloudflare-lib/db.js";
import { onRequestPost as grantFn } from "../functions/api/apps/6a8b5eb7787b8a4d6a18f662/functions/admin-grant.js";
import { readFileSync } from "node:fs";

let failed = 0;
const assert = (c, m) => {
  console.log((c ? "ok " : "FAIL ") + m);
  if (!c) failed++;
};
const DAY = 86400000;

// ---- the offer
const start = Math.max(Date.parse(OFFER_START), Date.now() - DAY);
const now = start + DAY;
const fresh = { id: "n1", created_date: new Date(start + 3600e3).toISOString() };
let o = offerFor(fresh, now);
assert(o && o.trialActive, "a new account is on the free week of Pro");
assert(!o.discountActive && !o.discountPct && !DISCOUNT_ON, "the discount after the week is off until payments are set up");
o = offerFor(fresh, now + 8 * DAY);
assert(o && !o.trialActive && !o.discountActive, "after the week: back on Free, and no discount yet");
assert(offerFor({ id: "old", created_date: new Date(Date.parse(OFFER_START) - DAY).toISOString() }) === null, "accounts from before the trial started don't get it");
assert(!offerFor({ ...fresh, noTrial: true }, now).trialActive, "an address that already had a trial gets none");
assert(TRIAL_WORDS === "Enjoy a free week of Pro membership until we get our plans set up.", "the owner's trial words");
for (const f of ["src/components/chat/PlanNotice.jsx", "src/components/profile/SubscriptionPanel.jsx"]) assert(readFileSync(new URL("../" + f, import.meta.url), "utf8").includes("TRIAL_WORDS"), `${f} shows the owner's words`);

// ---- one trial per person
const sq = new DatabaseSync(":memory:");
sq.exec(readFileSync(new URL("../db/schema.sql", import.meta.url), "utf8"));
const db = {
  prepare(sql) {
    const st = sq.prepare(sql);
    let args = [];
    const api = { bind: (...a) => ((args = a), api), all: async () => ({ results: st.all(...args) }), first: async () => st.get(...args) || null, run: async () => st.run(...args) };
    return api;
  },
};
const sys = { system: true };
const a = await create(db, "User", sys, { email: "sam.lee@gmail.com", role: "user" });
assert(await claimTrial(db, "sam.lee@gmail.com", a.id), "the first account with an address gets the free week");
assert(await claimTrial(db, "sam.lee@gmail.com", a.id), "asking again for the same account is fine");
const b = await create(db, "User", sys, { email: "samlee+2@gmail.com", role: "user" });
assert(!(await claimTrial(db, "samlee+2@gmail.com", b.id)), "the same Gmail address with dots or + doesn't get a second week");
assert((await getRow(db, "User", b.id)).noTrial === true, "that account is marked noTrial");
const c = await create(db, "User", sys, { email: "other@site.com", role: "user" });
assert(await claimTrial(db, "other@site.com", c.id), "a different person gets their own week");
assert(trialEmail("A.B+x@GoogleMail.com") === "ab@gmail.com" && trialEmail("a.b@site.com") === "a.b@site.com", "addresses are compared the way the mail provider reads them");
const keys = sq.prepare("SELECT email_key FROM trial_used").all().map((r) => r.email_key).join();
assert(!keys.includes("@") && !keys.includes("sam"), "only fingerprints are kept, never the addresses");

// ---- the fingerprint is kept 12 months after its account is deleted, then deleted too
{
  const used = (email) => create(db, "User", sys, { email, role: "user" });
  const t0 = Date.now(), count = () => sq.prepare("SELECT COUNT(*) AS n FROM trial_used").get().n;
  const d = await used("dana@site.com");
  await claimTrial(db, "dana@site.com", d.id, t0);
  await trialAccountGone(db, d.id, t0);
  sq.prepare("DELETE FROM rows WHERE id = ?").run(d.id);
  const d2 = await used("dana@site.com");
  assert(!(await claimTrial(db, "dana@site.com", d2.id, t0 + 364 * DAY)), "deleting the account and making it again within 12 months doesn't give another free week");
  const d3 = await used("dana@site.com");
  assert(TRIAL_KEEP_DAYS === 365 && (await claimTrial(db, "dana@site.com", d3.id, t0 + 366 * DAY)), "after 12 months the fingerprint is gone");
  await trialAccountGone(db, d3.id, t0 + 366 * DAY);
  sq.prepare("DELETE FROM rows WHERE id = ?").run(d3.id);
  const before = count();
  await expireTrials(db, t0 + (366 + 364) * DAY);
  assert(count() === before, "the daily cleanup keeps it until then");
  await expireTrials(db, t0 + (366 + 366) * DAY);
  assert(count() === before - 1 && sq.prepare("SELECT COUNT(*) AS n FROM trial_used WHERE user_id = ?").get(a.id).n === 1, "and deletes it after, while open accounts keep theirs");
  // An account deleted some other way (its row is just gone) starts its 12 months at the next cleanup.
  const e = await used("eli@site.com");
  await claimTrial(db, "eli@site.com", e.id, t0);
  sq.prepare("DELETE FROM rows WHERE id = ?").run(e.id);
  await expireTrials(db, t0 + 10 * DAY);
  assert(sq.prepare("SELECT gone_at FROM trial_used WHERE user_id = ?").get(e.id).gone_at === t0 + 10 * DAY, "an account deleted some other way starts its 12 months at the next cleanup");
  const words = readFileSync(new URL("../src/pages/Legal.jsx", import.meta.url), "utf8").replace(/\s+/g, " ");
  assert(/while your account is open and for 12 months after it's deleted\. Then we delete it\./.test(words) && /within 12 months, the new account doesn't get another free week\./.test(words) && !/It stays even if you delete your account/.test(words), "the Terms and Privacy Policy say 12 months");
}

// ---- Monitor never shows anyone's messages
await create(db, "AiActivity", sys, { userId: a.id, bucket: "galaxy", prompt: "my secret homework question" });
const seenByAdmin = await query(db, "AiActivity", { id: "boss", role: "admin" });
assert(seenByAdmin.length === 1 && !("prompt" in seenByAdmin[0]) && seenByAdmin[0].bucket === "galaxy", "an admin sees the count, never the words someone wrote");
const seenByOwner = await query(db, "AiActivity", { id: a.id, role: "user" });
assert(seenByOwner[0].prompt === "my secret homework question", "the person who wrote it still sees their own");
const F = "../functions/api/apps/6a8b5eb7787b8a4d6a18f662/functions/";
for (const p of [F + "monitor-activity.js", F + "userActivity.js", "../src/components/monitor/UserDetail.jsx", "../src/components/monitor/GrowthCard.jsx"]) {
  const src = readFileSync(new URL(p, import.meta.url), "utf8");
  assert(!/\.prompt\b|prompt:/.test(src), `${p.split("/").pop()} doesn't hand out what people wrote`);
}

// ---- plan sources: trial, Monitor grant, purchase
let purchases = [];
const kv = new Map();
const KV = { get: async (k, t) => (kv.has(k) ? (t === "json" ? JSON.parse(kv.get(k)) : kv.get(k)) : null), put: async (k, v) => void kv.set(k, v), delete: async (k) => void kv.delete(k), list: async () => ({ keys: [] }) };
let me = { id: "boss", role: "admin" };
globalThis.fetch = async (url) => {
  const u = String(url);
  if (u.includes("entities/User/me")) return new Response(JSON.stringify(me));
  if (u.includes("entities/Base44Purchase")) {
    const id = JSON.parse(decodeURIComponent(u.split("q=")[1].split("&")[0])).appUserId;
    return new Response(JSON.stringify(purchases.filter((p) => p.appUserId === id)));
  }
  return new Response("{}");
};
const req = () => new Request("https://nebuluxai.com/x", { method: "POST", headers: { authorization: "Bearer t" } });
const planOf = async (user) => {
  const d = {};
  const p = await basePlanOf(KV, req(), user, undefined, d);
  return { plan: p, source: d.source };
};
const u = { id: "t1", created_date: new Date(Date.now() - 3600e3).toISOString() };
let r = await planOf(u);
assert(r.plan === "pro" && r.source === "trial", "a new account is on Pro through the trial");

const grant = async (patch) => {
  const res = await grantFn({ request: new Request("https://nebuluxai.com/x", { method: "POST", headers: { authorization: "Bearer t" }, body: JSON.stringify({ grants: [{ userId: u.id, ...patch }] }) }), env: { PUBLISHED_HTML: KV } });
  return { status: res.status, body: await res.json() };
};
let g = await grant({ plan: "free", planExpiresAt: null });
assert(g.status === 200, "Monitor can change a trial account's plan");
r = await planOf(u);
assert(r.plan === "pro" && r.source === "trial", "Monitor putting a trial account on Free doesn't end the free week (owner + Vidish 2026-12-23)");
g = await grant({ plan: "team", planExpiresAt: null });
r = await planOf(u);
assert(g.status === 200 && r.plan === "team" && r.source === "grant", "Monitor can give a plan");
g = await grant({ plan: "pro" });
r = await planOf(u);
assert(g.status === 200 && r.plan === "pro", "Monitor can change a plan it gave");
g = await grant({ plan: "free", planExpiresAt: null });
g = await grant({ endTrial: "because" });
r = await planOf(u);
assert(r.plan === "pro" && r.source === "trial", "the free week can't be ended without one of the two reasons (broke the Terms, abused the offer)");
g = await grant({ endTrial: "abuse" });
r = await planOf(u);
assert(g.status === 200 && r.plan === "free", "ending the free week because someone abused the offer works");
await grant({ plan: "pro" });
{
  const { TRIAL_END_REASONS } = await import("../cloudflare-lib/credits.js");
  assert(TRIAL_END_REASONS.join() === "terms,abuse", "the only reasons are breaking the Terms and abusing the offer");
  const legal = readFileSync(new URL("../src/pages/Legal.jsx", import.meta.url), "utf8");
  assert(!/can end a free week early/i.test(legal) && /won't end your free week early/.test(legal) && /break these terms or abuse the offer/.test(legal), "the Terms say the free week ends early only for breaking the Terms or abusing the offer");
}

purchases = [{ appUserId: u.id, productId: "pro", status: "paid" }];
g = await grant({ plan: "free", planExpiresAt: null });
assert(g.status === 409 && /bought Pro/.test(g.body.error), "a plan someone bought can't be changed from Monitor");
assert(JSON.parse(kv.get(`grant:${u.id}`)).plan === "pro", "nothing was saved for them");
g = await grant({ banned: true });
assert(g.status === 200, "Monitor can still manage the account itself (here: a ban)");
await grant({ banned: false });
purchases = [{ appUserId: u.id, productId: "pro", status: "canceled" }];
g = await grant({ plan: "free", planExpiresAt: null });
assert(g.status === 200, "a canceled purchase doesn't block plan changes");
globalThis.fetch = async (url) => (String(url).includes("entities/User/me") ? new Response(JSON.stringify(me)) : new Response("down", { status: 500 }));
g = await grant({ plan: "team" });
assert(g.status === 409, "if purchases can't be checked, the plan isn't changed");
me = { id: "x", role: "user" };
g = await grant({ plan: "team" });
assert(g.status === 403, "only admins can change plans");

// ZIP downloads, GitHub and custom domains are open to every plan (lib/exportAccess.js), so nothing
// tells people the free week leaves them out.
{
  const src = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
  const openToAll = /allowed: true/.test(src("src/lib/exportAccess.js"));
  const legal = src("src/pages/Legal.jsx"), week = legal.slice(legal.indexOf("<h2>Free week of Pro</h2>"), legal.indexOf("</ul>", legal.indexOf("<h2>Free week of Pro</h2>")));
  const note = src("src/components/chat/PlanNotice.jsx");
  assert(!openToAll || (!/ZIP|GitHub|custom domain/i.test(week) && !/part of the free week/i.test(note)), "the Terms and the chat note don't claim the free week leaves out features every plan has");
}

// The Terms and Privacy: the owner's sentence for the free week, no leftover "no free trial" line,
// and no promise of the after-trial discount while it's turned off (cloudflare-lib/offers.js DISCOUNT_ON).
{
  const legal = readFileSync(new URL("../src/pages/Legal.jsx", import.meta.url), "utf8");
  const { TRIAL_WORDS, DISCOUNT_ON } = await import("../cloudflare-lib/offers.js");
  assert(legal.split(TRIAL_WORDS.replace(/^Enjoy/, "")).length >= 3, "the Terms and the Privacy Policy both say: " + TRIAL_WORDS);
  assert(!/no free trial/i.test(legal) && !/coming soon and can't be bought yet\. There is no/i.test(legal), "the Terms no longer say there is no free trial");
  assert(/No credit card is needed/.test(legal) && /The week is 7 days, counted from when your account is made\. Then the account goes back to the Free plan by itself: nothing is charged and nothing renews\. Buying Pro will be possible once payments open\./.test(legal) && /One free week per person/.test(legal), "the Terms say: no card, 7 days, then back to Free by itself, one per person");
  const { TRIAL_DAYS } = await import("../cloudflare-lib/offers.js");
  assert(TRIAL_DAYS === 7, "a free week is 7 days");
  assert(DISCOUNT_ON || !/20%|new-member discount/i.test(legal), "the Terms don't promise the after-trial discount while it's off");
  assert(/Payments are turned off for now/.test(legal), "the Terms still say payments are turned off");
}

if (failed) {
  console.error(failed + " failed");
  process.exit(1);
}
