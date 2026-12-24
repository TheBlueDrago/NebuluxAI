// Offline test for what nebuluxai.com does for Nebulux Orbit (functions/v1/orbit.js): the connected apps' permissions
// (sealed, least scopes, "Needs reconnect"), disconnecting them (cloudflare-lib/disconnect.js), and that the old Orbit
// chat that used to answer at nebuluxai.com/v1/orbit is closed. Sign-up is in test-orbit-signup.mjs.
// Run: node scripts/test-orbit.mjs
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
const assert = (c, m) => {
  if (!c) {
    console.error("FAIL", m);
    process.exitCode = 1;
  } else console.log("ok", m);
};

// ---- the old chat address is closed (Vidish 2026-12-23) ----
// It counted a weekly allowance and asked for older Terms, so it disagreed with Orbit's own server (50 credits every 5
// hours, no weekly limit) and with both Terms of Service.
{
  const { onRequestPost } = await import(new URL("../functions/v1/orbit.js", import.meta.url).href);
  const sq = new DatabaseSync(":memory:");
  const stmt = (q, args = []) => ({ bind: (...x) => stmt(q, x), all: async () => ({ results: sq.prepare(q).all(...args) }), first: async () => sq.prepare(q).get(...args) || null, run: async () => (/^\s*(select|pragma)/i.test(q) ? { results: sq.prepare(q).all(...args) } : sq.prepare(q).run(...args)) });
  const D = { prepare: (q) => stmt(q), batch: async (l) => { for (const x of l) await x.run(); } };
  const ask = async (body, token) => { const r = await onRequestPost({ request: new Request("https://nebuluxai.com/v1/orbit", { method: "POST", headers: { "content-type": "application/json", ...(token ? { authorization: "Orbit " + token } : {}) }, body: JSON.stringify(body) }), env: { DB: D } }); return [r.status, await r.json()]; };
  await ask({ action: "signup_settings" });
  const token = "a".repeat(48);
  sq.prepare("INSERT INTO orbit_tokens (token, user_id, name, at) VALUES (?, 'u1', 'Test', 1)").run(token);
  const old = ["chat", "plan", "me", "usage", "load", "save", "monitor", "monitor_act", "accept_terms", "decline_terms", "delete_data", "setbirth", "connections", "connect_url", "gmail_list", "gmail_send", "calendar_add", "drive_read", "web_search", "web_open", "exchange", "email_check", "sessions", ""];
  const answers = [];
  for (const action of old) answers.push(await ask({ action, confirmed: true, messages: [{ role: "user", content: "hi" }] }, token));
  assert(answers.every(([s, b]) => s === 410 && b.moved === true && /nebuluxorbit\.thebluedragonstriker\.workers\.dev/.test(b.error)), "every old action says Orbit has its own address, even with a real Orbit sign-in: " + old.filter((x, i) => answers[i][0] !== 410).join());
  const [st] = await ask({ action: "link" });
  assert(st === 401, "Sign in with Nebulux still works here (it needs the Nebulux sign-in)");
  const src = readFileSync(new URL("../functions/v1/orbit.js", import.meta.url), "utf8");
  assert(!/orbitGenerate|weeklyOf|orbit_usage|weekly limit|ORBIT_TERMS_VERSION|gmailSend/.test(src), "no chat, weekly allowance or old Terms are left in it");
}

// ---- connected apps: sealed permissions, least scopes, "Needs reconnect" (Oct 22 review) ----
const { seal, unseal, isSealed } = await import(new URL("../cloudflare-lib/seal.js", import.meta.url).href);
const { needsOf, googleAccess } = await import(new URL("../functions/v1/orbit.js", import.meta.url).href);
const { scopesFor, GOOGLE_SCOPES } = await import(new URL("../functions/v1/orbit-google/start.js", import.meta.url).href);
const env = { GOOGLE_CLIENT_ID: "test-id", GOOGLE_CLIENT_SECRET: "test-only-secret" };
const sealed = await seal(env, "1//refresh-abc", "u1|gmail");
assert(isSealed(sealed) && !sealed.includes("refresh-abc") && sealed.startsWith("s1.g."), "a refresh token is stored sealed, never in plain text");
assert((await unseal(env, sealed, "u1|gmail")) === "1//refresh-abc", "it opens again for its own row");
assert((await unseal(env, sealed, "u2|gmail")) === null, "a sealed value copied onto someone else's row won't open");
assert((await unseal({ GOOGLE_CLIENT_SECRET: "another" }, sealed, "u1|gmail")) === null, "a different secret can't open it");
assert((await unseal(env, "1//older-plain", "u1|gmail")) === "1//older-plain", "an older plain value still works (it's sealed on next use)");
assert((await seal({ ...env, ORBIT_TOKEN_KEY: "k" }, "x", "b")).startsWith("s1.k."), "ORBIT_TOKEN_KEY is used when it's set");
let threw = false; try { await seal({}, "x", "b"); } catch { threw = true; }
assert(threw, "with no secret at all, nothing is stored (it refuses instead of saving plain text)");
assert(!/gmail\.send/.test(GOOGLE_SCOPES.gmail) && /gmail\.readonly/.test(GOOGLE_SCOPES.gmail), "Connect Gmail asks only to read");
assert(/gmail\.readonly/.test(scopesFor("gmail", "send")) && /gmail\.send/.test(scopesFor("gmail", "send")), "turning sending on asks for gmail.send on top");
assert(scopesFor("gmail", "delete") === GOOGLE_SCOPES.gmail && scopesFor("drive", "send") === GOOGLE_SCOPES.drive, "nothing else can be asked for");
assert(needsOf("gmail", "openid https://www.googleapis.com/auth/gmail.readonly").join() === "send", "read-only Gmail: sending needs additional access");
assert(needsOf("gmail", null).length === 0, "connections from before the granted list was kept count as having what they were given");
assert(needsOf("calendar", "openid email").join() === "read,add", "a permission unticked on Google's screen shows as missing");
// googleAccess against a stand-in database and Google
const row = { refresh: "1//older-plain", email: "me@example.com", scopes: null, status: null };
let have = true;
const db = { prepare: (sql) => ({ bind: (...a) => ({
  first: async () => (have ? { ...row } : null),
  run: async () => { if (/status = 'reconnect'/.test(sql)) row.status = "reconnect"; else if (/SET refresh = \?, scopes = \?, status = NULL/.test(sql)) Object.assign(row, { refresh: a[0], scopes: a[1], status: null }); return {}; },
}) }) };
const realFetch = globalThis.fetch;
let sent = "";
globalThis.fetch = async (url, init) => { sent = String(init && init.body); return new Response(JSON.stringify({ access_token: "ya29.x", scope: "openid https://www.googleapis.com/auth/gmail.readonly" }), { status: 200 }); };
let a = await googleAccess(env, db, "u1", "gmail");
assert(a.token === "ya29.x" && /refresh_token=1%2F%2Folder-plain/.test(sent), "an older plain permission still works");
assert(isSealed(row.refresh) && (await unseal(env, row.refresh, "u1|gmail")) === "1//older-plain" && /gmail\.readonly/.test(row.scopes), "...and is sealed, with what was granted, after that");
a = await googleAccess(env, db, "u1", "gmail");
assert(a.token && /refresh_token=1%2F%2Folder-plain/.test(sent), "a sealed permission is opened to ask Google for access");
globalThis.fetch = async () => new Response(JSON.stringify({ error: "invalid_grant" }), { status: 400 });
a = await googleAccess(env, db, "u1", "gmail");
assert(a.status === "reconnect" && row.status === "reconnect", "a permission Google no longer accepts shows Needs reconnect");
globalThis.fetch = async () => { throw new Error("offline"); };
row.status = null;
a = await googleAccess(env, db, "u1", "gmail");
assert(a.status === "down" && row.status === null, "Google being unreachable isn't mistaken for a dead permission");
have = false;
assert((await googleAccess(env, db, "u1", "gmail")).status === "none", "not connected says so");
globalThis.fetch = realFetch;
// Connect asks for the permission screen with a POST; the address names only what's needed.
const { connectAddress } = await import(new URL("../functions/v1/orbit.js", import.meta.url).href);
const states = [];
const sdb = { prepare: () => ({ bind: (...a) => ({ run: async () => states.push(a) }) }) };
let u = new URL(await connectAddress(env, sdb, "https://nebuluxai.com", "u1", "gmail", "", "https://nebuluxorbit.thebluedragonstriker.workers.dev/"));
assert(u.host === "accounts.google.com" && !/gmail\.send/.test(u.searchParams.get("scope")) && u.searchParams.get("redirect_uri") === "https://nebuluxai.com/v1/orbit-google/callback", "Connect Gmail opens Google's screen asking only to read");
assert(states[0][1] === "u1" && states[0][2] === "gmail https://nebuluxorbit.thebluedragonstriker.workers.dev/" && u.searchParams.get("state") === states[0][0] && !u.href.includes("test-only-secret"), "a one-time state remembers who and where (no secret in the address)");
u = new URL(await connectAddress(env, sdb, "https://nebuluxai.com", "u1", "gmail", "send", "https://nebuluxorbit.thebluedragonstriker.workers.dev/"));
assert(/gmail\.send/.test(u.searchParams.get("scope")) && u.searchParams.get("include_granted_scopes") === "true", "Allow sending asks for gmail.send, keeping what was granted");
u = new URL(await connectAddress({ GITHUB_CLIENT_ID: "gh" }, sdb, "https://nebuluxai.com", "u1", "github", "", "https://nebuluxorbit.thebluedragonstriker.workers.dev/"));
assert(u.host === "github.com" && states[2][2].startsWith("github ") && u.searchParams.get("redirect_uri") === "https://nebuluxai.com/github/callback/orbit", "GitHub uses its own screen and return address");

// ---- disconnecting: Google hears about it only when the last Google app goes (cloudflare-lib/disconnect.js) ----
{
  const { disconnectApp, withdrawAllGoogle } = await import(new URL("../cloudflare-lib/disconnect.js", import.meta.url).href);
  const sq = new DatabaseSync(":memory:");
  sq.exec("CREATE TABLE orbit_connections (user_id TEXT, provider TEXT, refresh TEXT, PRIMARY KEY (user_id, provider))");
  const D = { prepare: (q) => { let args = []; const s = { bind: (...x) => ((args = x), s), all: async () => ({ results: sq.prepare(q).all(...args) }), run: async () => sq.prepare(q).run(...args) }; return s; } };
  const kept = () => sq.prepare("SELECT provider FROM orbit_connections WHERE user_id = 'u1' ORDER BY provider").all().map((x) => x.provider).join();
  const put = async (provider, value) => sq.prepare("INSERT INTO orbit_connections VALUES ('u1', ?, ?)").run(provider, await seal(env, value, "u1|" + provider));
  const told = [], real = globalThis.fetch;
  globalThis.fetch = async (url, init) => { told.push(url + " " + init.body); return new Response("{}"); };
  await put("gmail", "1//gmail"); await put("calendar", "1//calendar"); await put("slack", '{"access":"xoxp-secret"}');
  let d = await disconnectApp(env, D, "u1", "gmail");
  assert(d.ok && !d.withdrawn && kept() === "calendar,slack" && !told.length, "disconnecting Gmail deletes its permission and leaves Google Calendar working");
  d = await disconnectApp(env, D, "u1", "slack");
  assert(d.ok && kept() === "calendar" && !told.length, "disconnecting Slack tells Google nothing");
  d = await disconnectApp(env, D, "u1", "calendar");
  assert(d.withdrawn && kept() === "" && told.join() === "https://oauth2.googleapis.com/revoke token=1%2F%2Fcalendar", "disconnecting the last Google app ends the permission with Google");
  assert((await disconnectApp(env, D, "u1", "calendar")).ok && told.length === 1, "disconnecting something that isn't connected is fine");
  await put("drive", "1//drive"); await put("notion", '{"access":"ntn-secret"}'); told.length = 0;
  assert((await withdrawAllGoogle(env, D, "u1")) === 1 && told.length === 1 && /drive/.test(told[0]), "deleting an account ends Google's permission, and no other app's permission goes to Google");
  globalThis.fetch = async () => { throw new Error("offline"); };
  assert((await disconnectApp(env, D, "u1", "drive")).ok && kept() === "notion", "with Google unreachable, our copy is still deleted");
  globalThis.fetch = real;
  const route = readFileSync(new URL("../functions/v1/connect/index.js", import.meta.url), "utf8"), del = readFileSync(new URL("../cloudflare-lib/accountdelete.js", import.meta.url), "utf8");
  assert(/await disconnectApp\(env, db, uid, k\)/.test(route) && del.indexOf("await withdrawAllGoogle(env, db, uid)") > 0 && del.indexOf("await withdrawAllGoogle(env, db, uid)") < del.indexOf("for (const [table, col] of ACCOUNT_TABLES)"), "Connectors and account deletion both use it (deletion before the permissions are gone)");
}
