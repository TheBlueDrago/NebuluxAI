// Offline test (owner 2026-12-22): someone who says "I don't agree" to the user agreement is signed
// out on every device, and that email can't sign in or sign up again (email + password, sign-up code
// or Google). Also: without accepting, the AI, the web search tool and publishing refuse.
// In-memory SQLite and KV; email and Google are faked. Run: node scripts/test-decline.mjs
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { create } from "../cloudflare-lib/db.js";
import { handleAuth, googleCallback, sessionUser, REMOVED_MESSAGE } from "../cloudflare-lib/auth.js";
import { useOwnDb } from "../cloudflare-lib/published.js";

let failed = 0;
const assert = (c, m) => {
  if (!c) {
    failed++;
    console.error("FAIL", m);
  } else console.log("ok", m);
};

const sql = new DatabaseSync(":memory:");
sql.exec(readFileSync(new URL("../db/schema.sql", import.meta.url), "utf8"));
const stmt = (q, args = []) => ({
  bind: (...a) => stmt(q, a),
  first: async () => sql.prepare(q).get(...args) ?? null,
  all: async () => ({ results: sql.prepare(q).all(...args) }),
  run: async () => ({ meta: { changes: Number(sql.prepare(q).run(...args).changes) } }),
});
const db = { prepare: (q) => stmt(q), batch: async (list) => Promise.all(list.map((s) => s.run())) };
const store = new Map();
const kv = {
  get: async (k, type) => (store.has(k) ? (type === "json" ? JSON.parse(store.get(k)) : store.get(k)) : null),
  put: async (k, v) => void store.set(k, String(v)),
  delete: async (k) => void store.delete(k),
  list: async ({ prefix = "" } = {}) => ({ keys: [...store.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true }),
};
const mails = [];
let googleEmail = "";
globalThis.fetch = async (url, init) => {
  const u = String(url);
  if (u.includes("resend.com")) {
    mails.push(JSON.parse(init.body));
    return new Response("{}");
  }
  if (u.startsWith("https://oauth2.googleapis.com/token")) {
    const part = Buffer.from(JSON.stringify({ aud: "gid", email: googleEmail, email_verified: true, name: "G" })).toString("base64url");
    return new Response(JSON.stringify({ id_token: `x.${part}.y` }));
  }
  throw new Error("unexpected fetch " + u);
};
const env = { RESEND_API_KEY: "test", PUBLISHED_HTML: kv, DB: db, GOOGLE_CLIENT_ID: "gid", GOOGLE_CLIENT_SECRET: "s" };
const req = (token) => new Request("https://nebuluxai.com/api/x", { headers: token ? { authorization: `Bearer ${token}` } : {} });
const auth = (path, body, token) => handleAuth(db, env, req(token), path, body);
const signUp = async (email, password) => {
  mails.length = 0;
  let r = await auth("auth/register", { email, password });
  if (r.status !== 200) return r;
  const code = mails[0].text.match(/\d{6}/)[0];
  return auth("auth/verify-otp", { email, otp_code: code });
};

// Someone signs up and signs in on two devices.
let r = await signUp("kid@example.com", "longenough1");
assert(r.status === 200 && r.body.access_token, "a new person signs up");
const phone = r.body.access_token;
const laptop = (await auth("auth/login", { email: "kid@example.com", password: "longenough1" })).body.access_token;
const me = await sessionUser(db, req(phone));
assert(me && me.email === "kid@example.com", "signed in on two devices");

// The agreement, through the real accept-terms function.
useOwnDb(db);
const { onRequestPost: terms } = await import("../functions/api/apps/6a8b5eb7787b8a4d6a18f662/functions/accept-terms.js");
const termsCall = async (body, token) => {
  const res = await terms({ request: new Request("https://nebuluxai.com/api/apps/x/functions/accept-terms", { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify(body) }), env });
  return { status: res.status, body: await res.json() };
};
r = await termsCall({ action: "get" }, phone);
assert(r.status === 200 && r.body.accepted === false, "a new account hasn't accepted the agreement yet");

// Without accepting: the web search tool and the AI refuse (the AI's check is in chatCompletion.js).
const { onRequestPost: browse } = await import("../functions/api/apps/6a8b5eb7787b8a4d6a18f662/functions/web-browse.js");
const res = await browse({ request: new Request("https://nebuluxai.com/x", { method: "POST", headers: { authorization: `Bearer ${phone}`, "content-type": "application/json" }, body: JSON.stringify({ action: "search", q: "cats" }) }), env });
assert(res.status === 403 && (await res.json()).terms === true, "not accepted: the web search tool refuses");
const chatSrc = readFileSync(new URL("../functions/api/apps/6a8b5eb7787b8a4d6a18f662/functions/chatCompletion.js", import.meta.url), "utf8");
const pubSrc = readFileSync(new URL("../cloudflare-lib/published.js", import.meta.url), "utf8");
assert(/!internal && !\(await termsAccepted\(/.test(chatCompletionCheck(chatSrc)), "not accepted: the AI (chats, websites, games, cloud sessions) refuses");
assert(/termsAccepted\(env\.PUBLISHED_HTML, user\)\)\) return json\(\{ error: TERMS_MESSAGE/.test(pubSrc), "not accepted: publishing a website or game refuses");
function chatCompletionCheck(s) {
  return s;
}

// "I don't agree": removed, signed out everywhere.
r = await termsCall({ action: "decline" }, phone);
assert(r.status === 400, "declining needs the confirm step first");
r = await termsCall({ action: "decline", confirmed: true }, phone);
assert(r.status === 200 && r.body.removed === true, "declining removes the account");
assert(!(await sessionUser(db, req(phone))) && !(await sessionUser(db, req(laptop))), "it's signed out on every device");

// Can't come back: sign in, sign up again, Forgot password or Google.
mails.length = 0;
r = await auth("auth/login", { email: "kid@example.com", password: "longenough1" });
assert(r.status === 403 && r.body.message === REMOVED_MESSAGE && !r.body.access_token, "signing in again is refused, with a clear message");
r = await auth("auth/login", { email: "KID@example.com ", password: "longenough1" });
assert(r.status === 403, "the same email in capitals is refused too");
r = await auth("auth/login", { email: "kid@example.com", password: "wrongwrong1" });
assert(r.status === 401, "a wrong password still just says it's wrong (doesn't show the account was removed)");
r = await auth("auth/register", { email: "kid@example.com", password: "anotherpw12" });
assert(r.status === 403 && r.body.message === REMOVED_MESSAGE && mails.length === 0, "signing up again with that email is refused (no code sent)");
r = await auth("auth/verify-otp", { email: "kid@example.com", otp_code: "123456" });
assert(r.status === 403, "an old sign-up code can't get back in either");
r = await auth("auth/reset-password-request", { email: "kid@example.com" });
assert(r.status === 200 && mails.length === 0, "Forgot password sends nothing (same answer as for anyone)");
googleEmail = "kid@example.com";
const gres = await googleCallback(db, env, new Request("https://nebuluxai.com/api/apps/auth/google/callback?state=" + "a".repeat(32) + "&code=c", { headers: { cookie: `nx_google=${"a".repeat(32)}./chat` } }));
const loc = gres.headers.get("location") || "";
assert(/google=failed/.test(loc) && /why=removed/.test(loc) && !/access_token/.test(loc), "Continue with Google is refused too");
assert(/This account was removed/.test(readFileSync(new URL("../src/pages/Login.jsx", import.meta.url), "utf8")), "the login page explains a refused Google sign-in");

// Someone else is unaffected.
r = await signUp("friend@example.com", "longenough1");
assert(r.status === 200 && r.body.access_token, "other people can still sign up");
const ownerish = await create(db, "User", { system: true }, { email: "boss@example.com", role: "admin" });
assert(ownerish && ownerish.id, "(an admin account)");

if (failed) {
  console.error(failed + " failed");
  process.exit(1);
}
console.log("\nall passed");
