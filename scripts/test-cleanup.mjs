// Offline test (Vidish 2026-12-23): deleting one website or game takes everything kept under its name with it
// (cloudflare-lib/pagecleanup.js, through the real functions/api/[[path]].js), and the once-a-day cleanup deletes
// what the Privacy Policy says we only keep for a while (cloudflare-lib/cleanup.js).
// In-memory SQLite stands in for D1 and a Map for KV. Nothing real is touched. Run: node scripts/test-cleanup.mjs
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { useOwnDb, kvKey } from "../cloudflare-lib/published.js";
import { create, getRow } from "../cloudflare-lib/db.js";
import { sha } from "../cloudflare-lib/auth.js";
import { applyGrant } from "../cloudflare-lib/credits.js";
import { emailRemoved } from "../cloudflare-lib/bans.js";
import { recordVisitor } from "../cloudflare-lib/siteauth.js";
import { keysOf } from "../cloudflare-lib/siteaikeys.js";
import { rate, addComment, reportComment } from "../cloudflare-lib/reviews.js";
import { setShowcase } from "../cloudflare-lib/showcase.js";
import { blockedKey } from "../cloudflare-lib/reports.js";
import { blockChild } from "../cloudflare-lib/childblock.js";
import { claimTrial, trialAccountGone } from "../cloudflare-lib/trials.js";
import { ACCOUNT_TABLES } from "../cloudflare-lib/accountdelete.js";
import { onRequest as api } from "../functions/api/[[path]].js";
import { dailyCleanup } from "../cloudflare-lib/cleanup.js";

let failed = 0;
const assert = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) failed++; };
const DAY = 86400000;
const read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");

const sq = new DatabaseSync(":memory:");
sq.exec(read("db/schema.sql"));
for (const [t, col] of ACCOUNT_TABLES) if (t !== "comment_reports" && t !== "site_ai_keys") sq.exec(`CREATE TABLE IF NOT EXISTS ${t} (${col} TEXT, note TEXT)`);
sq.exec("CREATE TABLE IF NOT EXISTS dms (a TEXT, b TEXT); CREATE TABLE IF NOT EXISTS friends (a TEXT, b TEXT); CREATE TABLE IF NOT EXISTS error_log (user_id TEXT); CREATE TABLE IF NOT EXISTS waitlist (email TEXT)");
const db = {
  prepare(q) {
    let args = [];
    const st = {
      bind: (...a) => ((args = a), st),
      first: async (col) => { const r = sq.prepare(q).get(...args); return r === undefined ? null : col ? r[col] : { ...r }; },
      all: async () => ({ results: sq.prepare(q).all(...args).map((r) => ({ ...r })) }),
      run: async () => ({ meta: { changes: Number(sq.prepare(q).run(...args).changes) } }),
    };
    return st;
  },
  batch: async (list) => { const out = []; for (const s of list) out.push(await s.run()); return out; },
};
const n = (sql, ...a) => sq.prepare(sql).get(...a).n;
const store = new Map(), meta = new Map();
const KV = {
  async get(k, type) { const v = store.get(k); if (v == null) return null; const t = typeof type === "string" ? type : type && type.type; return t === "json" ? JSON.parse(v) : v; },
  async getWithMetadata(k, type) { return { value: await KV.get(k, type), metadata: meta.get(k) || null }; },
  async put(k, v, o) { store.set(k, String(v)); if (o && o.metadata) meta.set(k, o.metadata); },
  async delete(k) { store.delete(k); meta.delete(k); },
  async list({ prefix = "" } = {}) { return { keys: [...store.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true }; },
};
// Cloudflare's address for custom domains.
const cfCalls = [];
globalThis.fetch = async (url, init) => {
  const u = String(url);
  if (u.includes("api.cloudflare.com")) { cfCalls.push(`${(init && init.method) || "GET"} ${u.split("/").pop()}`); return new Response(JSON.stringify({ success: true, result: {} })); }
  throw new Error("unexpected fetch " + u);
};
globalThis.caches = { default: { match: async () => undefined, put: async () => {} } };
const env = { DB: db, PUBLISHED_HTML: KV, CF_ZONE_ID: "z", CF_API_TOKEN: "t" };
useOwnDb(db);

const sys = { system: true };
const mk = (email, role = "user") => create(db, "User", sys, { email, full_name: email.split("@")[0], role });
const tokenFor = async (uid) => {
  const t = "nx_" + [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, "0")).join("");
  sq.prepare("INSERT INTO sessions (token_hash, user_id, expires) VALUES (?, ?, ?)").run(await sha(t), uid, Date.now() + DAY);
  return t;
};
const call = async (token, method, rest, body) => {
  const path = ["apps", "6a8b5eb7787b8a4d6a18f662", ...rest.split("/")];
  const res = await api({ request: new Request("https://nebuluxai.com/api/" + path.join("/"), { method, headers: { authorization: "Bearer " + token, "content-type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) }), params: { path }, env, waitUntil() {} });
  return res.status;
};
const put = (entity, id, by, data, days = 0) => sq.prepare("INSERT INTO rows VALUES (?, ?, ?, ?, ?, ?)").run(entity, id, by, new Date(Date.now() - days * DAY).toISOString(), new Date().toISOString(), JSON.stringify(data));

const ann = await mk("ann@site.com"), bob = await mk("bob@site.com"), cat = await mk("cat@site.com");
const annT = await tokenFor(ann.id), bobT = await tokenFor(bob.id);

// ---- a website with everything it can have
const website = async (id, name, owner, days) => {
  put("PublishedSite", id, owner.id, { name }, days);
  await KV.put(kvKey("site", name), "<html></html>", { metadata: { owner: owner.id } });
  for (const k of ["inbox", "siteauth", "sitevars", "siteai", "review:site", "flag:site"]) await KV.put(`${k}:${name}`, "{}");
  await KV.put(`sitedomain:${name}`, JSON.stringify({ hostname: `www.${name}.com`, id: `cf-${name}` }));
  await KV.put(`domain:www.${name}.com`, JSON.stringify({ site: name, owner: owner.id }));
  await KV.put("customdomains", JSON.stringify([...((await KV.get("customdomains", "json")) || []), `www.${name}.com`]));
  await setShowcase(KV, name, { owner: owner.id, title: name });
  await recordVisitor(db, name, { email: "visitor@site.com", name: "Vi" });
  put("SiteProduct", `sp-${id}`, owner.id, { siteName: name, name: "Mug" });
  await keysOf(db, name, owner.id); // makes the table
  sq.prepare("INSERT INTO site_ai_keys (id, site, user_id, name, company, sealed, added) VALUES (?, ?, ?, 'Shop chat', 'openai', 's1.g.x', '2026-12-26')").run(`k-${id}`, name, owner.id);
  await rate(db, "site", name, cat.id, 5);
  await addComment(db, "site", name, cat, "What a lovely website");
  await reportComment(db, sq.prepare("SELECT id FROM comments WHERE item = ?").get(name).id, bob.id);
};
const leftOf = (name) => [
  ...[...store.keys()].filter((k) => k.endsWith(":" + name) || k === `domain:www.${name}.com`),
  ...["customdomains", "showcase"].filter((k) => (store.get(k) || "").includes(name)),
  ...(n("SELECT COUNT(*) AS n FROM site_users WHERE site = ?", name) ? ["site_users"] : []),
  ...(n("SELECT COUNT(*) AS n FROM site_ai_keys WHERE site = ?", name) ? ["AI keys"] : []),
  ...(n("SELECT COUNT(*) AS n FROM rows WHERE entity = 'SiteProduct' AND data LIKE ?", `%"${name}"%`) ? ["products"] : []),
  ...(n("SELECT COUNT(*) AS n FROM ratings WHERE item = ?", name) + n("SELECT COUNT(*) AS n FROM comments WHERE item = ?", name) ? ["reviews"] : []),
];
await website("s1", "annsite", ann, 5);
await website("s2", "bobsite", bob, 5);
const full = leftOf("annsite").length;
assert(full >= 13, `the test website has something in every place (${full})`);

assert((await call(annT, "PUT", "entities/PublishedSite/s1", { hidden: true })) === 200 && leftOf("annsite").length === full, "Unpublish only hides a website: nothing kept for it is deleted");
assert([403, 404].includes(await call(bobT, "DELETE", "entities/PublishedSite/s1")) && leftOf("annsite").length === full, "someone else can't delete it, and nothing is lost by trying");
put("PublishedSite", "copy", bob.id, { name: "annsite" }, 1); // a copycat's own record with Ann's name
assert((await call(bobT, "DELETE", "entities/PublishedSite/copy")) === 200 && leftOf("annsite").length === full, "deleting a copycat record with the same name takes nothing from the real website");
assert((await call(annT, "DELETE", "entities/PublishedSite/s1")) === 200, "the owner deletes her website");
assert(leftOf("annsite").length === 0, "everything kept for it is gone: page, form messages, who signed in, secrets, AI settings and keys, domain, gallery spot, products, ratings, comments" + (leftOf("annsite").length ? " (left: " + leftOf("annsite").join(", ") + ")" : ""));
assert(cfCalls.join() === "DELETE cf-annsite", "its domain is taken off at Cloudflare too");
assert(leftOf("bobsite").length === full && n("SELECT COUNT(*) AS n FROM comment_reports") === 1, "another website keeps everything");

// A website an admin took down: its stored copy is the record of the take-down.
await KV.put(blockedKey("site", "bobsite"), "2026-12-23");
assert((await call(bobT, "DELETE", "entities/PublishedSite/s2")) === 200, "an owner can delete a website that was taken down");
assert(store.has(kvKey("site", "bobsite")) && store.has("review:site:bobsite") && !leftOf("bobsite").some((k) => /inbox|siteauth|sitevars|siteai|AI keys|site_users|domain|reviews/.test(k)), "its stored page stays as the record of the take-down, people's information goes");

// ---- a game
put("PublishedGame", "g1", ann.id, { name: "pong" }, 5);
await KV.put(kvKey("game", "pong"), "<html></html>", { metadata: { owner: ann.id } });
await KV.put("plays", JSON.stringify({ pong: { count: 3, users: [bob.id] }, chess: { count: 1, users: [bob.id] } }));
await KV.put("legacyplays", JSON.stringify({ pong: 40, chess: 2 }));
await rate(db, "game", "pong", bob.id, 4);
await KV.put(`gamesave:${bob.id}:pong`, "{}");
assert((await call(annT, "DELETE", "entities/PublishedGame/g1")) === 200, "the owner deletes her game");
assert(!store.has(kvKey("game", "pong")) && !(await KV.get("plays", "json")).pong && !(await KV.get("legacyplays", "json")).pong && !n("SELECT COUNT(*) AS n FROM ratings WHERE kind = 'game'"), "its page, play count and ratings go");
assert((await KV.get("plays", "json")).chess.count === 1 && (await KV.get("legacyplays", "json")).chess === 2 && store.has(`gamesave:${bob.id}:pong`), "other games' counts stay, and players keep their own progress (it's with their account)");

// ---- the daily cleanup
const now = Date.now();
const longAgo = new Date(now - 366 * DAY).toISOString(), lately = new Date(now - 100 * DAY).toISOString();
const dan = await mk("dan@site.com"), eve = await mk("eve@site.com"), fay = await mk("fay@site.com"), boss = await mk("boss@site.com", "admin");
for (const u of [dan, eve, fay, boss]) await applyGrant(KV, u.id, { banned: true, removed: true, email: u.email });
await KV.put("removed-users", JSON.stringify([dan, eve, fay, boss].map((u) => ({ userId: u.id, email: u.email, at: u === eve ? lately : longAgo }))));
await KV.put(`grant:${fay.id}`, JSON.stringify({ removed: false })); // let back in some other way
await blockChild(db, "kid@site.com", now - 366 * DAY);
await claimTrial(db, "old@site.com", "gone1", now - 400 * DAY);
await trialAccountGone(db, "gone1", now - 366 * DAY);
sq.prepare("INSERT INTO sessions (token_hash, user_id, expires) VALUES ('old', ?, ?)").run(ann.id, now - 1);
sq.prepare("INSERT INTO codes (email, purpose, code_hash, expires) VALUES ('x@site.com', 'signup', 'h', ?)").run(now - 1);

assert((await dailyCleanup({}, now)) === false && (await dailyCleanup({ DB: db }, now)) === false, "without the database or storage it does nothing");
assert((await dailyCleanup(env, now)) === true, "the first visit of the day runs it");
assert(!(await getRow(db, "User", dan.id)) && !(await emailRemoved(KV, "dan@site.com")), "an account removed over 12 months ago is deleted, and its email isn't blocked any more");
assert((await getRow(db, "User", eve.id)) && (await emailRemoved(KV, "eve@site.com")), "one removed 100 days ago is still there and still blocked");
assert((await getRow(db, "User", fay.id)) && (await getRow(db, "User", boss.id)), "an account that was let back in, or an admin's, is never deleted by it");
assert(JSON.parse(store.get("removed-users")).map((r) => r.userId).join() === eve.id, "only the one still inside its 12 months stays on the list");
assert(!n("SELECT COUNT(*) AS n FROM child_blocks") && !n("SELECT COUNT(*) AS n FROM trial_used WHERE user_id = 'gone1'"), "scrambled codes older than 12 months are deleted");
assert(!n("SELECT COUNT(*) AS n FROM sessions WHERE expires < ?", now) && !n("SELECT COUNT(*) AS n FROM codes") && n("SELECT COUNT(*) AS n FROM sessions") >= 2, "so are expired sign-ins and codes, not the ones in use");
// Once a day, however many visits and copies of the server.
sq.prepare("INSERT INTO codes (email, purpose, code_hash, expires) VALUES ('y@site.com', 'signup', 'h', ?)").run(now - 1);
assert((await dailyCleanup(env, now + 60000)) === false, "the next visit doesn't run it again");
const other = await import("../cloudflare-lib/cleanup.js?copy=2"); // another copy of the server
assert((await other.dailyCleanup(env, now + 2 * 3600000)) === false && n("SELECT COUNT(*) AS n FROM codes") === 1, "neither does another copy of the server the same day");
assert((await dailyCleanup(env, now + 25 * 3600000)) === true && !n("SELECT COUNT(*) AS n FROM codes"), "the next day it runs again");
// At most 5 accounts a day, so a visit never waits on a long job.
const many = [];
for (let i = 0; i < 7; i++) many.push(await mk(`many${i}@site.com`));
for (const u of many) await applyGrant(KV, u.id, { banned: true, removed: true, email: u.email });
await KV.put("removed-users", JSON.stringify(many.map((u) => ({ userId: u.id, email: u.email, at: longAgo }))));
await dailyCleanup(env, now + 50 * 3600000);
assert(JSON.parse(store.get("removed-users")).length === 2, "at most 5 removed accounts are deleted a day, the rest the next");
const mw = read("functions/_middleware.js");
assert(mw.indexOf("dailyCleanup(context.env)") > 0 && mw.indexOf("dailyCleanup(context.env)") < mw.indexOf("if (MAINTENANCE"), "every request can start it, also while the site is down for maintenance");

// ---- the words
const legal = read("src/pages/Legal.jsx").replace(/\s+/g, " ");
assert(/Deleting just one site or game deletes what was kept for it in the same way\./.test(legal), "the Privacy Policy says deleting one site or game deletes what was kept for it");
assert(legal.split("when the website or its owner's account is deleted, when you delete your Nebulux AI account").length === 2 && /the website or its owner's account is deleted, you delete your Nebulux AI account with that email address, or you ask us to delete it/.test(legal), "and lists account deletion with the things that delete a website's Google sign-ins, in both places");
for (const f of ["src/components/designer/SiteDashboard.jsx", "src/components/profile/PublishedSites.jsx", "src/pages/chat/DesignerDashboard.jsx"]) assert(/Its form messages, list of who signed in, variables, AI keys, connected domain and comments are deleted too\./.test(read(f)), `${f.split("/").pop()} says what goes before deleting`);

console.log(failed ? `\n${failed} failed` : "\nall cleanup checks passed");
process.exit(failed ? 1 : 0);
