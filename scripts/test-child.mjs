// Under-13 accounts and deleting an account (owner + Vidish 2026-12-23): the scrambled 12-month record
// (cloudflare-lib/childblock.js), what an account deletion takes with it (cloudflare-lib/accountdelete.js),
// the birthday answer (age.js), Monitor's "Delete (under 13)" (admin-grant.js), Nebulux Orbit's link
// (functions/v1/orbit-child.js) and sign-up refusing the address (auth.js). In-memory SQLite stands in for
// D1 and a Map for KV. Nothing real is touched. Run: node scripts/test-child.mjs
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { useOwnDb, kvKey } from "../cloudflare-lib/published.js";
import { create, getRow } from "../cloudflare-lib/db.js";
import { sha, handleAuth } from "../cloudflare-lib/auth.js";
import { childKey, blockChild, childBlocked, CHILD_BLOCK_DAYS, CHILD_SIGNUP_MESSAGE, CHILD_REMOVED_MESSAGE } from "../cloudflare-lib/childblock.js";
import { ACCOUNT_TABLES } from "../cloudflare-lib/accountdelete.js";
import { linkSecret, LINK_HEADER } from "../cloudflare-lib/servicelink.js";
import { recordVisitor } from "../cloudflare-lib/siteauth.js";
import { onRequestPost as ageFn } from "../functions/api/apps/6a8b5eb7787b8a4d6a18f662/functions/age.js";
import { onRequestPost as grantFn } from "../functions/api/apps/6a8b5eb7787b8a4d6a18f662/functions/admin-grant.js";
import { onRequestPost as orbitChild } from "../functions/v1/orbit-child.js";
import { onRequestPost as deleteFn } from "../functions/api/apps/6a8b5eb7787b8a4d6a18f662/functions/delete-account.js";
import { banKept, banUntil, expireBans, BAN_BLOCK_DAYS } from "../cloudflare-lib/banblock.js";

let failed = 0;
const assert = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) failed++; };
const DAY = 86400000;

// ---- a pretend D1 (statements run when awaited, like D1, so a missing table is a rejected promise)
const sq = new DatabaseSync(":memory:");
sq.exec(readFileSync(new URL("../db/schema.sql", import.meta.url), "utf8"));
sq.exec("CREATE TABLE user_ages (user_id TEXT PRIMARY KEY, birth TEXT NOT NULL, at INTEGER NOT NULL)");
sq.exec("CREATE TABLE orbit_ages (user_id TEXT PRIMARY KEY, birth TEXT NOT NULL, at INTEGER NOT NULL)");
for (const [t, col] of ACCOUNT_TABLES) sq.exec(`CREATE TABLE IF NOT EXISTS ${t} (${col} TEXT, note TEXT)`);
sq.exec("CREATE TABLE dms (a TEXT, b TEXT, note TEXT); CREATE TABLE friends (a TEXT, b TEXT); CREATE TABLE error_log (user_id TEXT, msg TEXT)");
sq.exec("CREATE TABLE IF NOT EXISTS waitlist (email TEXT, at TEXT)");
const db = {
  prepare(q) {
    let args = [];
    const st = {
      bind: (...a) => ((args = a), st),
      first: async (col) => { const r = sq.prepare(q).get(...args); return r === undefined ? null : col ? r[col] : { ...r }; },
      all: async () => ({ results: sq.prepare(q).all(...args).map((r) => ({ ...r })) }),
      run: async () => ({ meta: { changes: sq.prepare(q).run(...args).changes } }),
    };
    return st;
  },
  batch: async (list) => { const out = []; for (const s of list) out.push(await s.run()); return out; },
};
const count = (sql, ...a) => sq.prepare(sql).get(...a).n;

// ---- a pretend KV
const store = new Map(), meta = new Map();
const KV = {
  async get(k, type) { const v = store.get(k); if (v == null) return null; const t = typeof type === "string" ? type : type && type.type; return t === "json" ? JSON.parse(v) : v; },
  async getWithMetadata(k, type) { return { value: await KV.get(k, type), metadata: meta.get(k) || null }; },
  async put(k, v, opts) { store.set(k, String(v)); if (opts && opts.metadata) meta.set(k, opts.metadata); },
  async delete(k) { store.delete(k); meta.delete(k); },
  async list({ prefix = "" } = {}) { return { keys: [...store.keys()].filter((k) => k.startsWith(prefix)).sort().map((name) => ({ name })), list_complete: true }; },
};
const env = { DB: db, PUBLISHED_HTML: KV };
useOwnDb(db);

// ---- people
const sys = { system: true };
const mk = (email, role = "user") => create(db, "User", sys, { email, full_name: email.split("@")[0], role });
const tokenFor = async (uid) => {
  const t = "nx_" + [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, "0")).join("");
  sq.prepare("INSERT INTO sessions (token_hash, user_id, expires) VALUES (?, ?, ?)").run(await sha(t), uid, Date.now() + DAY);
  return t;
};
const call = async (fn, token, body) => {
  const res = await fn({ request: new Request("https://nebuluxai.com/x", { method: "POST", headers: { authorization: "Bearer " + token, "content-type": "application/json" }, body: JSON.stringify(body) }), env });
  return { status: res.status, body: await res.json() };
};
const birthday = (years, days = 0) => {
  const n = new Date();
  return new Date(Date.UTC(n.getUTCFullYear() - years, n.getUTCMonth(), n.getUTCDate() + days)).toISOString().slice(0, 10);
};
// Everything an account can have: chats, a published site with its stored page, AI usage records, saves,
// messages, plan records and a sign-in.
const fill = async (u) => {
  const now = new Date().toISOString();
  sq.prepare("INSERT INTO logins (email, user_id, pw_hash, pw_salt, verified) VALUES (?, ?, 'h', 's', 1)").run(u.email, u.id);
  sq.prepare("INSERT INTO chats (user_id, note) VALUES (?, 'a chat')").run(u.id);
  sq.prepare("INSERT INTO wallets (user_id, note) VALUES (?, 'coins')").run(u.id);
  sq.prepare("INSERT INTO orbit_data (user_id, note) VALUES (?, 'goals')").run(u.id);
  sq.prepare("INSERT INTO dms (a, b, note) VALUES (?, 'someone', 'hi')").run(u.id);
  sq.prepare("INSERT INTO friends (a, b) VALUES ('someone', ?)").run(u.id);
  sq.prepare("INSERT INTO error_log (user_id, msg) VALUES (?, 'oops')").run(u.id);
  const site = "site-" + u.id.slice(-6);
  sq.prepare("INSERT INTO rows VALUES ('PublishedSite', ?, ?, ?, ?, ?)").run("ps-" + u.id, u.id, now, now, JSON.stringify({ name: site }));
  sq.prepare("INSERT INTO rows VALUES ('AiActivity', ?, ?, ?, ?, ?)").run("aa-" + u.id, u.id, now, now, JSON.stringify({ userId: u.id, bucket: "galaxy" }));
  await KV.put(kvKey("site", site), "<html>" + site + "</html>", { metadata: { owner: u.id } });
  for (const k of [`grant:${u.id}`, `bonus:${u.id}`, `welcome:${u.id}`, `terms:${u.id}`, `twofa:${u.id}`, `twofa-dev:${u.id}:abc`, `gamesave:${u.id}:g1`, `usage:${u.id}:2026-12`, `seen:${u.email}`]) await KV.put(k, "{}");
  // Kept under their website's name: form messages, its own Google app, variables, AI settings, who signed in.
  for (const k of ["inbox", "siteauth", "sitevars", "siteai"]) await KV.put(`${k}:${site}`, "{}");
  await recordVisitor(db, site, { email: "visitor@site.com", name: "Vi" });
  await recordVisitor(db, "bakery", { email: u.email.toUpperCase(), name: "Me" }); // they signed in on someone else's website
  sq.prepare("INSERT INTO rows VALUES ('SiteProduct', ?, ?, ?, ?, ?)").run("sp-" + u.id, u.id, now, now, JSON.stringify({ siteName: site, name: "Mug", creatorEmail: u.email }));
  sq.prepare("INSERT INTO waitlist (email, at) VALUES (?, 'x')").run(u.email);
  // Lists that many accounts share.
  const add = async (key, fn, empty) => KV.put(key, JSON.stringify(fn((await KV.get(key, "json")) || empty)));
  await add("plays", (p) => ({ ...p, pong: { count: 9, users: [...((p.pong && p.pong.users) || []), u.id] } }), {});
  await add("contact", (c) => ({ messages: [...c.messages, { id: "m" + u.id, message: "help", email: u.email, userId: "" }] }), { messages: [] });
  await add("adminlog", (l) => [{ at: now, by: "boss@site.com", what: "remove-account", details: { userId: "x", email: u.email } }, ...l], []);
  await KV.put(`teamof:${u.email}`, "team-owner");
  await add("team:team-owner", (t) => ({ ...t, memberEmails: [...t.memberEmails, u.email] }), { ownerId: "team-owner", memberEmails: [], pendingRemovalEmails: [] });
  return site;
};
const gone = async (u, site) => {
  const left = [];
  if (await getRow(db, "User", u.id)) left.push("account");
  if (count("SELECT COUNT(*) AS n FROM logins WHERE user_id = ?", u.id)) left.push("sign-in");
  if (count("SELECT COUNT(*) AS n FROM sessions WHERE user_id = ?", u.id)) left.push("signed-in devices");
  for (const t of ["chats", "wallets", "orbit_data", "user_ages", "orbit_ages"]) if (count(`SELECT COUNT(*) AS n FROM ${t} WHERE user_id = ?`, u.id)) left.push(t);
  if (count("SELECT COUNT(*) AS n FROM dms WHERE a = ?1 OR b = ?1", u.id) + count("SELECT COUNT(*) AS n FROM friends WHERE a = ?1 OR b = ?1", u.id)) left.push("messages/friends");
  if (count("SELECT COUNT(*) AS n FROM error_log WHERE user_id = ?", u.id)) left.push("error log id");
  if (count("SELECT COUNT(*) AS n FROM rows WHERE created_by_id = ?", u.id)) left.push("published/AI records");
  if (store.has(kvKey("site", site))) left.push("stored website");
  for (const [k, v] of store) {
    if (k.includes(u.id) || k.includes(u.email) || k.endsWith(":" + site)) left.push("kv " + k.replace(u.id, "<id>"));
    else if (v.toLowerCase().includes(u.email) || (k !== "adminlog" && v.includes(u.id))) left.push("kv inside " + k);
  }
  if (count("SELECT COUNT(*) AS n FROM site_users WHERE site = ? OR lower(email) = ?", site, u.email)) left.push("Google sign-ins on websites");
  if (count("SELECT COUNT(*) AS n FROM waitlist WHERE email = ?", u.email)) left.push("waitlist");
  return left;
};

// ---- the scrambled record
assert(CHILD_BLOCK_DAYS === 365, "the record is kept 12 months (365 days)");
assert((await childKey("Kid.One+school@GoogleMail.com")) === (await childKey("kidone@gmail.com")), "Gmail dots, + and googlemail.com count as one address");
assert((await childKey("kid@site.com")) !== (await childKey("kid2@site.com")), "different addresses get different codes");
await blockChild(db, "test.block@site.com", Date.now());
const rec = sq.prepare("SELECT fp, until FROM child_blocks").all();
assert(rec.length === 1 && /^[0-9a-f]{64}$/.test(rec[0].fp) && !rec[0].fp.includes("test"), "only a SHA-256 code is kept, never the address");
assert(await childBlocked(db, "test.block@site.com"), "that address can't sign up again");
assert(!(await childBlocked(db, "someone.else@site.com")), "other addresses can");
assert(await childBlocked(db, "test.block@site.com", Date.now() + 364 * DAY), "still blocked after 364 days");
assert(!(await childBlocked(db, "test.block@site.com", Date.now() + 366 * DAY)), "free again after 12 months");
assert(count("SELECT COUNT(*) AS n FROM child_blocks") === 0, "and the expired record is deleted, not just ignored");

// ---- a 10-year-old's birthday in Nebulux AI
const kid = await mk("kid.one+x@gmail.com"), grown = await mk("grown.up@site.com"), boss = await mk("boss@site.com", "admin");
const kidSite = await fill(kid), grownSite = await fill(grown);
const kidTok = await tokenFor(kid.id), grownTok = await tokenFor(grown.id), bossTok = await tokenFor(boss.id);
let r = await call(ageFn, kidTok, { action: "get" });
assert(r.status === 200 && r.body.needBirth === true, "a new account is asked for its birthday");
r = await call(ageFn, kidTok, { action: "set", birth: birthday(10) });
assert(r.status === 200 && r.body.removed === true && r.body.message === CHILD_REMOVED_MESSAGE, "an under-13 birthday deletes the account at once and says so");
let left = await gone(kid, kidSite);
assert(left.length === 0, "everything of theirs is deleted, birthday included" + (left.length ? " (left: " + left.join(", ") + ")" : ""));
assert(count("SELECT COUNT(*) AS n FROM child_blocks") === 1, "one scrambled record is kept for the 12 months");
r = await call(ageFn, kidTok, { action: "get" });
assert(r.status === 401, "their old sign-in no longer works");
left = await gone(grown, grownSite);
assert(left.length >= 8 && store.has(kvKey("site", grownSite)) && (await getRow(db, "User", grown.id)), "someone else's account and website are untouched");
const kept = [["inbox", "siteauth", "sitevars", "siteai"].every((k) => store.has(`${k}:${grownSite}`)), count("SELECT COUNT(*) AS n FROM site_users WHERE site = ?", grownSite) === 1, count("SELECT COUNT(*) AS n FROM site_users WHERE site = 'bakery'") === 1, (await KV.get("plays", "json")).pong.users.join() === grown.id, (await KV.get("plays", "json")).pong.count === 9, (await KV.get("contact", "json")).messages.length === 1, (await KV.get("team:team-owner", "json")).memberEmails.join() === grown.email, store.has(`teamof:${grown.email}`), store.has(`twofa:${grown.id}`)];
assert(kept.every(Boolean), "so is what's kept for them: messages, sign-ins, secrets, team, two-step setup (and the game's play count)" + (kept.every(Boolean) ? "" : " " + JSON.stringify(kept)));
assert((await KV.get("adminlog", "json")).length === 2 && (await KV.get("adminlog", "json")).every((e) => e.by === "boss@site.com" && e.details.userId), "the admin log keeps every action and who did it, only the deleted address is gone");

// ---- signing up again with the same address
let a = await handleAuth(db, env, new Request("https://nebuluxai.com/api/auth/register", { method: "POST" }), "auth/register", { email: "KidOne@gmail.com", password: "Violet-Harbor-58-x" });
assert(a.status === 403 && a.body.message === CHILD_SIGNUP_MESSAGE, "signing up again with the address (any dots or capitals) is refused for 12 months");
assert(!/13|child|age|birthday/i.test(CHILD_SIGNUP_MESSAGE) && /support@nebuluxai\.com/.test(CHILD_SIGNUP_MESSAGE), "the refusal doesn't say why (nobody can learn the address was a child's) and gives the support address");
const authSrc = readFileSync(new URL("../cloudflare-lib/auth.js", import.meta.url), "utf8");
assert(/if \(!userId && \(\(await childBlocked\(db, email\)\) \|\| \(await banKept\(db, email\)\)\)\) return fail\("blocked"\);/.test(authSrc), "Google sign-in can't make a new account with the address either (nor for someone who deleted a banned account)");
assert(/"blocked"/.test(readFileSync(new URL("../src/pages/Login.jsx", import.meta.url), "utf8")), "the sign-in page explains a blocked Google sign-in");

// ---- 13 and older keep their account
r = await call(ageFn, grownTok, { action: "set", birth: birthday(13, -1) });
assert(r.status === 200 && r.body.ok && !r.body.blocked && !r.body.removed && (await getRow(db, "User", grown.id)), "a 13-year-old keeps their account");

// ---- a birthday saved before this rule
const early = await mk("early@site.com"), earlySite = await fill(early), earlyTok = await tokenFor(early.id);
sq.prepare("INSERT INTO user_ages (user_id, birth, at) VALUES (?, ?, ?)").run(early.id, birthday(11), Date.now() - 30 * DAY);
r = await call(ageFn, earlyTok, { action: "get" });
left = await gone(early, earlySite);
assert(r.body.removed === true && left.length === 0, "an under-13 birthday saved before the rule is deleted the next time they come back");

// ---- Monitor: "Delete (under 13)", when a parent or guardian asks
const asked = await mk("parent.asked@site.com"), askedSite = await fill(asked);
r = await call(grantFn, grownTok, { action: "delete-child", userId: asked.id });
assert(r.status === 403 && (await getRow(db, "User", asked.id)), "only an admin can delete an account this way");
r = await call(grantFn, bossTok, { action: "delete-child", userId: boss.id });
assert(r.status === 400 && (await getRow(db, "User", boss.id)), "an admin account can't be deleted this way");
r = await call(grantFn, bossTok, { action: "delete-child", userId: asked.id });
left = await gone(asked, askedSite);
assert(r.status === 200 && r.body.ok && left.length === 0, "Monitor deletes the account and everything of theirs");
assert(await childBlocked(db, "parent.asked@site.com"), "and the address can't sign up again for 12 months");
r = await call(grantFn, bossTok, { action: "delete-child", userId: asked.id });
assert(r.status === 404, "deleting it twice just says it's gone");

// ---- Nebulux Orbit asks here when someone enters an under-13 birthday there
const secret = await linkSecret(db);
const orbitAsk = async (headers, body) => {
  const res = await orbitChild({ request: new Request("https://nebuluxai.com/v1/orbit-child", { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) }), env });
  return { status: res.status, body: await res.json() };
};
const orbitKid = await mk("orbit.kid@site.com"), orbitKidSite = await fill(orbitKid);
sq.prepare("INSERT INTO orbit_ages (user_id, birth, at) VALUES (?, ?, ?)").run(orbitKid.id, birthday(9), Date.now());
sq.prepare("INSERT INTO orbit_ages (user_id, birth, at) VALUES (?, ?, ?)").run(grown.id, birthday(30), Date.now());
r = await orbitAsk({}, { user_id: orbitKid.id });
assert(r.status === 401 && (await getRow(db, "User", orbitKid.id)), "nobody without Orbit's private code can delete accounts");
r = await orbitAsk({ [LINK_HEADER]: "0".repeat(64) }, { user_id: orbitKid.id });
assert(r.status === 401 && (await getRow(db, "User", orbitKid.id)), "a wrong code is refused");
r = await orbitAsk({ [LINK_HEADER]: secret }, { user_id: "x" });
assert(r.status === 400, "an account id that doesn't look right is refused");
r = await orbitAsk({ [LINK_HEADER]: secret }, { user_id: grown.id });
assert(r.status === 200 && r.body.removed === false && (await getRow(db, "User", grown.id)), "Orbit can't delete someone 13 or older, even with the code");
r = await orbitAsk({ [LINK_HEADER]: secret }, { user_id: orbitKid.id });
left = await gone(orbitKid, orbitKidSite);
assert(r.status === 200 && r.body.removed === true && left.length === 0, "an under-13 birthday entered in Orbit deletes the whole account");
assert(await childBlocked(db, "orbit.kid@site.com"), "and blocks the address for 12 months");

// ---- deleting an account doesn't lift a suspension or a ban (cloudflare-lib/banblock.js)
{
  const signUp = async (email) => {
    const req = new Request("https://nebuluxai.com/api/apps/x/auth/register", { method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": "198.51.100.77" }, body: JSON.stringify({ email, password: "Sunny-river-42!" }) });
    const res = await handleAuth(db, env, req, "register", { email, password: "Sunny-river-42!" });
    return { status: res.status, message: (res.body && res.body.message) || "" };
  };
  const leave = async (email, grant) => {
    const u = await mk(email);
    if (grant) store.set(`grant:${u.id}`, JSON.stringify(grant));
    const out = await call(deleteFn, await tokenFor(u.id), {});
    return { ok: out.status === 200 && out.body.success === true && !(await getRow(db, "User", u.id)) && !store.has(`grant:${u.id}`), id: u.id };
  };
  const soon = new Date(Date.now() + 3 * DAY).toISOString(), past = new Date(Date.now() - DAY).toISOString();
  assert((await leave("banned.one@site.com", { banned: true })).ok, "a banned person can still delete their account, and it's all deleted");
  assert((await signUp("banned.one@site.com")).status === 403, "but the same email can't sign up again");
  assert((await signUp("banned.one+new@site.com")).status === 403, "nor the same address with a + in it");
  const said = (await signUp("banned.one@site.com")).message;
  assert(said === CHILD_SIGNUP_MESSAGE && !/ban|suspen/i.test(said), "the answer doesn't say why");
  assert((await banKept(db, "banned.one@site.com", Date.now() + (BAN_BLOCK_DAYS - 1) * DAY)) && !(await banKept(db, "banned.one@site.com", Date.now() + (BAN_BLOCK_DAYS + 1) * DAY)), "for 12 months");
  assert(!JSON.stringify(sq.prepare("SELECT * FROM ban_blocks").all()).includes("banned.one"), "only a scrambled code of the address is kept");
  await leave("paused.one@site.com", { blockedUntil: soon });
  assert((await banKept(db, "paused.one@site.com")) && !(await banKept(db, "paused.one@site.com", Date.parse(soon) + 1)), "a suspension keeps the address out only until it ends");
  await leave("fine.one@site.com", null);
  await leave("over.one@site.com", { blockedUntil: past });
  await leave("network.one@site.com", { networkLimit: true });
  assert(!(await banKept(db, "fine.one@site.com")) && !(await banKept(db, "over.one@site.com")) && !(await banKept(db, "network.one@site.com")), "everyone else can come back whenever they like");
  assert((await signUp("fine.one@site.com")).status !== 403, "and signing up again works");
  assert(banUntil({ role: "admin", banned: true }, null) === 0, "an admin is never kept out");
  let u = await call(grantFn, bossTok, { action: "unblock-email", email: "Banned.One@site.com " });
  assert(u.status === 200 && u.body.was === true && !(await banKept(db, "banned.one@site.com")), "Monitor can let an address back in");
  u = await call(grantFn, bossTok, { action: "unblock-email", email: "nobody@site.com" });
  assert(u.body.was === false, "and says so when it wasn't blocked");
  assert((await call(grantFn, await tokenFor(grown.id), { action: "unblock-email", email: "paused.one@site.com" })).status === 403 && (await banKept(db, "paused.one@site.com")), "nobody else can");
  assert(!JSON.stringify(JSON.parse(store.get("adminlog") || "[]")).toLowerCase().includes("banned.one"), "the admin log doesn't keep the address");
  await expireBans(db, Date.now() + 400 * DAY);
  assert(count("SELECT COUNT(*) AS n FROM ban_blocks") === 0, "the codes are deleted when their time is over");
}

// ---- the Terms and Privacy Policy say the same
const legal = readFileSync(new URL("../src/pages/Legal.jsx", import.meta.url), "utf8").replace(/\s+/g, " ");
for (const [words, what] of [
  ["If the birthday entered is under 13, the account and its information are deleted right away", "Terms: under 13 is deleted right away"],
  ["Entering a false birthday breaks these terms, and the account will be removed", "Terms: a false birthday breaks the terms"],
  ["12 months", "the 12 months are written down"],
  ["support@nebuluxai.com", "the support address is in the Terms and Privacy Policy"],
  ["It's deleted when your account is deleted. If it's under 13, the account is deleted right away", "Privacy: the birthday is deleted with the account"],
]) assert(legal.includes(words), what);

console.log(failed ? `\n${failed} failed` : "\nall under-13 and account-deletion checks passed");
process.exit(failed ? 1 : 0);
