// Offline test: Nebulux Code's cloud sessions get an answer, also while nebuluxai.com is down for maintenance
// (owner 2026-12-25: "Say hi in one word." came back as "Something went wrong."). The real pieces run one after
// another, as online: the app's server (cloud-job.js) -> the background worker (workers/nebulux-cloud-jobs) ->
// the site router with maintenance on (workers/nebulux-site-router) -> functions/v1/cloud-chat.js -> the AI's
// server code, with Google, the accounts and Cloudflare's storage faked. Run: node scripts/test-cloud-chat.mjs
import { DatabaseSync } from "node:sqlite";
const at = (p) => new URL("../" + p, import.meta.url).href;
const { TERMS_VERSION } = await import(at("cloudflare-lib/terms.js"));
const assert = (c, m) => {
  if (!c) {
    console.error("FAIL", m);
    process.exitCode = 1;
  } else console.log("ok", m);
};

const APP = "/api/apps/6a8b5eb7787b8a4d6a18f662/functions/";
const sq = new DatabaseSync(":memory:");
const stmt = (q, args = []) => ({
  bind: (...a) => stmt(q, a),
  first: async () => sq.prepare(q).get(...args) ?? null,
  all: async () => ({ results: sq.prepare(q).all(...args) }),
  run: async () => ({ meta: { changes: sq.prepare(q).run(...args).changes } }),
});
const DB = { prepare: (q) => stmt(q), batch: async (list) => { for (const s of list) await s.run(); } };
const store = new Map();
const kv = { get: async (k, t) => (store.has(k) ? (t === "json" ? JSON.parse(store.get(k)) : store.get(k)) : k.startsWith("terms:") ? { version: TERMS_VERSION } : null), put: async (k, v) => store.set(k, v), delete: async (k) => store.delete(k), list: async () => ({ keys: [] }) };
const cache = new Map();
globalThis.caches = { default: { match: async (r) => (cache.has(r.url) ? new Response(cache.get(r.url)) : undefined), put: async (r, res) => cache.set(r.url, await res.text()), delete: async (r) => cache.delete(r.url) } };

const env = { PUBLISHED_HTML: kv, DB, GEMINI_API_KEY: "k", JOBS_KEY: "jobs-secret", SITE_AUTH_KEY: "site-secret" };
const cloudJob = await import(at("functions" + APP + "cloud-job.js"));
const cloudChat = await import(at("functions/v1/cloud-chat.js"));
const jobsWorker = await import(at("workers/nebulux-cloud-jobs/worker.js"));
const router = (await import(at("workers/nebulux-site-router/worker.js"))).default;

// Cloudflare's Durable Object: storage and an alarm that the test rings.
const objects = new Map();
const jobEnv = {
  JOBS_KEY: "jobs-secret",
  JOB: {
    idFromName: (n) => n,
    get: (n) => {
      if (!objects.has(n)) {
        const m = new Map();
        objects.set(n, new jobsWorker.CloudJob({ storage: { get: async (k) => m.get(k), put: async (k, v) => m.set(k, structuredClone(v)), delete: async (k) => m.delete(k), deleteAll: async () => m.clear(), setAlarm: async () => {} } }));
      }
      return { fetch: (u, i) => objects.get(n).fetch(new Request(u, i)) };
    },
  },
};

const people = { "Bearer t-1": { id: "u1", role: "user", is_verified: true }, "Bearer t-2": { id: "u2", role: "user", is_verified: true } };
const asked = [];
let google = () => 'data: {"candidates":[{"content":{"parts":[{"text":"Hi!"}]}}]}\n\n';
globalThis.fetch = async (input, init) => {
  const req = input instanceof Request ? input : new Request(input, init);
  const url = new URL(req.url);
  if (url.hostname.includes("nebulux-cloud-jobs")) return jobsWorker.default.fetch(req, jobEnv);
  if (url.hostname.includes("generativelanguage")) {
    asked.push(JSON.parse(await req.text()));
    const said = google();
    return said instanceof Response ? said : new Response(said, { status: 200, headers: { "content-type": "text/event-stream" } });
  }
  if (url.pathname.endsWith("/entities/User/me")) return new Response(JSON.stringify(people[req.headers.get("authorization")] || null));
  if (url.pathname.includes("/entities/")) return new Response("[]");
  // What the router lets through goes to the site's own server code.
  if (url.hostname === "nebuluxai.com") return site(req);
  return new Response("{}");
};
const site = async (req) => {
  const path = new URL(req.url).pathname;
  if (path === "/v1/cloud-chat") return cloudChat.onRequestPost({ request: req, env, waitUntil: () => {} });
  return new Response("the app", { status: 200 });
};
// A request from outside: through the router first, with maintenance on and no owner's pass.
const outside = (url, init) => router.fetch(new Request(url, init), { MAINTENANCE: "on", OWNER_KEY: "owner-secret", KV: null }, { waitUntil() {} });

const realFetch = globalThis.fetch;
let through = [];
globalThis.fetch = async (input, init) => {
  const req = input instanceof Request ? input : new Request(input, init);
  const url = new URL(req.url);
  // the background worker is outside: it has to go through the router like everyone else
  if (url.hostname === "nebuluxai.com" && !req.headers.get("x-through-router")) {
    through.push(url.pathname);
    const h = new Headers(req.headers);
    h.set("x-through-router", "1");
    return outside(req.url, { method: req.method, headers: h, body: req.method === "GET" ? undefined : await req.text() });
  }
  return realFetch(req);
};

const job = async (who, body) => {
  const r = await cloudJob.onRequestPost({ request: new Request("https://nebuluxai.com" + APP + "cloud-job", { method: "POST", headers: { authorization: who, "content-type": "application/json", "X-App-Id": "app" }, body: JSON.stringify(body) }), env });
  return [r.status, await r.json()];
};
const ring = async (user, id) => objects.get(`${user}:${id}`).alarm();

// ---- the reported message ----
let [s, d] = await job("Bearer t-1", { action: "start", id: "job-1", body: { prompt: "Say hi in one word.", question: "Say hi in one word.", model: "automatic" } });
assert(s === 200 && d.status === "running", "a cloud session starts");
await ring("u1", "job-1");
[s, d] = await job("Bearer t-1", { action: "get", id: "job-1" });
assert(d.status === "done" && d.content === "Hi!", `with maintenance on, "Say hi in one word." gets its answer (got ${JSON.stringify(d).slice(0, 120)})`);
assert(through.length === 1 && through[0] === "/v1/cloud-chat", "the background worker asks at /v1/cloud-chat");
assert(d.credits && d.credits.limits && d.credits.limits.session.used > 0, "and it counts toward the person's usage limits like any message");
const sent = JSON.stringify(asked[0]);
assert(sent.includes("Say hi in one word.") && !/ticket/.test(sent), "the AI gets the question, and never the ticket");

// ---- why it failed before ----
{
  const r = await outside("https://nebuluxai.com" + APP + "chatCompletion", { method: "POST", headers: { authorization: "Bearer t-1", "content-type": "application/json" }, body: "{}" });
  assert(r.status === 503 && /text\/html/.test(r.headers.get("content-type")), "the address it used before is the maintenance page for anyone without the owner's pass");
}

// ---- the door is locked ----
const { cloudTicket, cloudTicketOk } = await import(at("cloudflare-lib/cloudticket.js"));
const knock = async (who, body, e = env) => {
  const r = await cloudChat.onRequestPost({ request: new Request("https://nebuluxai.com/v1/cloud-chat", { method: "POST", headers: { ...(who ? { authorization: who } : {}), "content-type": "application/json" }, body: typeof body === "string" ? body : JSON.stringify(body) }), env: e, waitUntil() {} });
  return [r.status, await r.json()];
};
const good = await cloudTicket(env, "u1", "job-9");
const before = asked.length;
[s] = await knock("", { prompt: "hi", ticket: good });
assert(s === 401, "nobody gets in without being signed in");
[s] = await knock("Bearer t-1", { prompt: "hi" });
assert(s === 403, "or without a ticket");
[s] = await knock("Bearer t-2", { prompt: "hi", ticket: good });
assert(s === 403, "someone else's ticket doesn't work");
[s] = await knock("Bearer t-1", { prompt: "hi", ticket: good.slice(0, -2) + (good.endsWith("AA") ? "BB" : "AA") });
assert(s === 403, "a changed ticket doesn't work");
[s] = await knock("Bearer t-1", "not json");
assert(s === 403, "junk is refused, not crashed on");
const realNow = Date.now;
Date.now = () => realNow() + 16 * 60 * 1000;
assert(!(await cloudTicketOk(env, good, "u1")), "a ticket stops working after 15 minutes");
Date.now = realNow;
assert((await cloudTicketOk(env, good, "u1")) && !(await cloudTicketOk({}, good, "u1")) && !(await cloudTicketOk(env, null, "u1")), "it works until then, and never without the server's key");
{
  // signed with the other key the site has (visitors' sign-in tokens on published websites): not a cloud ticket
  const { visitorToken, sign } = await import(at("cloudflare-lib/siteauth.js"));
  assert(!(await cloudTicketOk(env, await visitorToken(env, "nova", { email: "a@b.c" }), "u1")) && !(await cloudTicketOk(env, await sign({ SITE_AUTH_KEY: env.JOBS_KEY }, { k: "other", u: "u1", x: 9e12 }), "u1")), "no other kind of token opens it");
}
assert(asked.length === before, "nothing that was refused reached the AI");

// ---- the AI's own "no" still comes through as it is ----
google = () => new Response('{"error":{"code":400,"message":"no"}}', { status: 400 });
await job("Bearer t-2", { action: "start", id: "job-2", body: { prompt: "hi", question: "hi", model: "claude_opus_4_8" } });
await ring("u2", "job-2");
[, d] = await job("Bearer t-2", { action: "get", id: "job-2" });
assert(d.status === "error" && /Pro/.test(d.error), "Space on the Free plan: the AI server's own message, not \"Something went wrong.\"");

// ---- the app: waiting, giving up, and asking the AI directly when the cloud part is down ----
const { waitForJob, cloudBroke, REFUSALS, GIVE_UP_MS, LOST_NOTE } = await import(at("src/lib/cloudSession.js"));
const quick = { sleep: async () => {} };
{
  let n = 0;
  const j = await waitForJob(async () => (++n < 3 ? { status: "running" } : { status: "done", content: "ok" }), "x", quick);
  assert(j.content === "ok" && n === 3, "it waits while the session runs");
  n = 0;
  const off = await waitForJob(async () => { if (++n < 40) throw new TypeError("Failed to fetch"); return { status: "done", content: "back" }; }, "x", quick);
  assert(off.content === "back", "offline for a while: it keeps asking, and gets the answer when it's back");
  n = 0;
  const no = await waitForJob(async () => { n++; throw Object.assign(new Error("no"), { response: { status: 503, data: {} } }); }, "x", quick);
  assert(no.status === "missing" && n === REFUSALS, "the server saying no again and again doesn't keep it waiting forever");
  let t = 0;
  const slow = await waitForJob(async () => ({ status: "running" }), "x", { ...quick, now: () => (t += 60000) });
  assert(slow.status === "missing" && t > GIVE_UP_MS, "a session that never finishes is given up after 20 minutes");
  const stop = new AbortController();
  stop.abort();
  const err = await waitForJob(async () => ({ status: "running" }), "x", { ...quick, signal: stop.signal }).catch((e) => e);
  assert(err.name === "AbortError", "Stop ends the wait");
}
assert(["", "Something went wrong.", "The cloud session couldn't reach the AI.", "Cloud session failed.", "Cloud sessions aren't set up yet.", "This cloud session ran out of time. Please send your message again."].every((error) => cloudBroke({ status: "error", error })) && cloudBroke({ status: "missing" }), "the cloud part's own failures are told apart");
assert(!cloudBroke({ status: "done", content: "" }) && !cloudBroke({ status: "error", error: "You've used up your 5-hour limit." }) && !cloudBroke({ status: "error", error: "Something went wrong.", credits: { tiers: {} } }) && !cloudBroke(null), "from the AI server's own answers, which are shown as they are");
{
  const { readFileSync } = await import("node:fs");
  const page = readFileSync(new URL("../src/components/CodePage.jsx", import.meta.url), "utf8");
  assert(/j\?\.status === "done" \? j : await streamChat\(req/.test(page) && /!cloudBroke\(j\)\) throw/.test(page), "Nebulux Code asks the AI directly when the cloud part is down");
  assert(LOST_NOTE.length > 10 && !/waitForJob\(p\.id\)/.test(page), "and picks up a session that was running when the tab closed");
}
