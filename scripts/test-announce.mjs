// Offline test: announcement emails follow the US CAN-SPAM law (functions/.../announce.js,
// functions/unsubscribe.js, cloudflare-lib/optout.js):
//   - nothing is sent without Nebulux LLC's postal address (POSTAL_ADDRESS);
//   - each email has a working one-click unsubscribe link (no sign-in, no email address in it), the
//     List-Unsubscribe headers mail apps show as "Unsubscribe", and the postal address;
//   - opening the link only shows a button (so mail scanners can't unsubscribe anyone), pressing it stops them,
//     a wrong or edited link doesn't, and people who unsubscribed are skipped next time, even with a new account.
// Run: node scripts/test-announce.mjs
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath, pathToFileURL } from "node:url";
const R = fileURLToPath(new URL("..", import.meta.url));
let failed = 0;
const assert = (c, m) => {
  if (!c) {
    console.error("FAIL", m);
    failed++;
  } else console.log("ok", m);
};

const sq = new DatabaseSync(":memory:");
const db = {
  prepare(sql) {
    const st = sq.prepare(sql);
    let args = [];
    const api = { bind: (...a) => ((args = a), api), all: async () => ({ results: st.all(...args) }), first: async () => st.get(...args) || null, run: async () => st.run(...args) };
    return api;
  },
};
sq.exec("CREATE TABLE rows (entity TEXT NOT NULL, id TEXT PRIMARY KEY, data TEXT)");
const users = [
  { id: "admin1", email: "owner@example.test", role: "admin", email_verified: true },
  { id: "u1", email: "Ana@Example.test", role: "user", email_verified: true },
  { id: "u2", email: "ben@example.test", role: "user", email_verified: true },
];
for (const u of users) sq.prepare("INSERT INTO rows (entity, id, data) VALUES ('User', ?, ?)").run(u.id, JSON.stringify(u));

const store = new Map();
const kv = { get: async (k, t) => (store.has(k) ? (t === "json" ? JSON.parse(store.get(k)) : store.get(k)) : null), put: async (k, v) => store.set(k, v), delete: async (k) => store.delete(k) };
const sent = [];
globalThis.fetch = async (url, init = {}) => {
  const u = String(url);
  if (u.includes("api.resend.com")) {
    sent.push(JSON.parse(init.body));
    return new Response('{"id":"x"}', { status: 200 });
  }
  if (u.endsWith("/entities/User/me")) return new Response(JSON.stringify(users[0]));
  if (u.includes("/entities/User")) return new Response(JSON.stringify(users));
  return new Response("{}");
};
const { onRequestPost: announce } = await import(pathToFileURL(R + "functions/api/apps/6a8b5eb7787b8a4d6a18f662/functions/announce.js").href);
const unsub = await import(pathToFileURL(R + "functions/unsubscribe.js").href);
const call = async (body, env) => {
  const r = await announce({ request: new Request("https://nebuluxai.com/api/apps/x/functions/announce", { method: "POST", headers: { authorization: "Bearer t", "content-type": "application/json" }, body: JSON.stringify(body) }), env, waitUntil: () => {} });
  return { status: r.status, body: await r.json() };
};
const base = { PUBLISHED_HTML: kv, DB: db, RESEND_API_KEY: "test" };
const ADDRESS = "123 Test Street, Testville, TX 75001";

let r = await call({ action: "send", id: "news-1", subject: "News", text: "Something new." }, base);
assert(r.status === 503 && /postal address/i.test(r.body.error) && sent.length === 0, "no postal address set: nothing is sent, and it says why");

r = await call({ action: "send", id: "news-1", subject: "News", text: "Something new." }, { ...base, POSTAL_ADDRESS: ADDRESS });
assert(r.status === 200 && r.body.sent === 3 && sent.length === 3, "with the address: every account gets it");
const toAna = sent.find((m) => m.to.includes("ana@example.test")) || {};
const link = (String(toAna.text).match(/https:\/\/nebuluxai\.com\/unsubscribe\?\S+/) || [])[0] || "";
assert(!!link, "the email has an unsubscribe link");
assert(toAna.text.includes(ADDRESS) && /Nebulux LLC/.test(toAna.text), "and Nebulux LLC's postal address");
assert(toAna.headers && toAna.headers["List-Unsubscribe"] === `<${link}>` && toAna.headers["List-Unsubscribe-Post"] === "List-Unsubscribe=One-Click", "and the headers mail apps show as their own Unsubscribe button");
assert(!/example\.test|%40/i.test(link), "the link doesn't carry the email address");
assert(new Set(sent.map((m) => (String(m.text).match(/unsubscribe\?\S+/) || [])[0])).size === 3, "each person's link is their own");

const env = { DB: db, PUBLISHED_HTML: kv };
let res = await unsub.onRequestGet({ request: new Request(link), env });
let html = await res.text();
assert(res.status === 200 && /<form method="post"/.test(html) && /Stop these emails/.test(html), "opening the link shows a button");
assert(!(await db.prepare("SELECT email FROM email_optout").all()).results.length, "just opening it unsubscribes no one (mail scanners open links)");

const bad = link.replace(/t=([^&]+)/, (_, t) => `t=${t.slice(0, -2)}xx`);
res = await unsub.onRequestPost({ request: new Request(bad, { method: "POST" }), env });
assert(res.status === 400, "an edited link doesn't work");
const other = link.replace("u=u1", "u=u2");
res = await unsub.onRequestPost({ request: new Request(other, { method: "POST" }), env });
assert(res.status === 400, "nobody can use their own token to stop someone else's emails");

res = await unsub.onRequestPost({ request: new Request(link, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: "List-Unsubscribe=One-Click" }), env });
html = await res.text();
assert(res.status === 200 && /Done/.test(html), "pressing the button (or the mail app's one-click Unsubscribe) works, no sign-in");
const list = (await db.prepare("SELECT email FROM email_optout").all()).results.map((x) => x.email);
assert(list.length === 1 && list[0] === "ana@example.test", "that email address is on the do-not-send list");

sent.length = 0;
r = await call({ action: "send", id: "news-2", subject: "More news", text: "Another thing." }, { ...base, POSTAL_ADDRESS: ADDRESS });
assert(r.body.sent === 2 && !sent.some((m) => m.to.includes("ana@example.test")), "the next announcement skips them");
r = await call({ action: "preview", id: "news-3" }, base);
assert(r.body.count === 2, "and the preview count leaves them out");

// The same person deletes their account and makes a new one: still no announcements.
sq.prepare("DELETE FROM rows WHERE id = 'u1'").run();
users.splice(1, 1, { id: "u9", email: "ana@example.test", role: "user", email_verified: true });
sq.prepare("INSERT INTO rows (entity, id, data) VALUES ('User', 'u9', ?)").run(JSON.stringify(users[1]));
sent.length = 0;
r = await call({ action: "send", id: "news-4", subject: "News 4", text: "Hi." }, { ...base, POSTAL_ADDRESS: ADDRESS });
assert(!sent.some((m) => m.to.includes("ana@example.test")), "a new account with the same email doesn't get them either");

// Works while the site is down for maintenance (the law says the link must keep working).
const fs = await import("node:fs");
const mw = fs.readFileSync(R + "functions/_middleware.js", "utf8");
const router = fs.readFileSync(R + "workers/nebulux-site-router/worker.js", "utf8");
assert(/ALLOWED = \[\/\^\\\/unsubscribe\$\//.test(mw), "the Pages address lets /unsubscribe through during maintenance");
assert(/path === "\/unsubscribe"/.test(router), "and so does nebuluxai.com's router");

// The Privacy Policy says so.
const legal = fs.readFileSync(R + "src/pages/Legal.jsx", "utf8");
assert(/announcement about Nebulux AI, which you can stop with the link at the bottom of each one/.test(legal) && /do-not-send list/.test(legal), "the Privacy Policy describes announcements and the do-not-send list");

if (failed) {
  console.log(`\n${failed} failed`);
  process.exit(1);
}
