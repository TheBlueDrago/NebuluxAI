// Offline test (owner 2026-12-25): a website's dashboard has an "AI API" section where its owner adds their own AI
// keys, each with a name. The keys are kept sealed, never come back out (not to the owner, an admin, a visitor or the
// page's code), only go to the company they're from, and answer the website's visitors. The real functions run here;
// in-memory SQLite stands in for D1, a Map for KV, and pretend companies answer. Nothing real is called.
// Run: node scripts/test-site-ai-keys.mjs
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { useOwnDb, kvKey, publish } from "../cloudflare-lib/published.js";
import { create } from "../cloudflare-lib/db.js";
import { sha } from "../cloudflare-lib/auth.js";
import { applyGrant } from "../cloudflare-lib/credits.js";
import { agree } from "../cloudflare-lib/apibilling.js";
import { blockedKey } from "../cloudflare-lib/reports.js";
import { accountData } from "../cloudflare-lib/mydata.js";
import { ACCOUNT_TABLES } from "../cloudflare-lib/accountdelete.js";
import { COMPANIES, COMPANY_IDS, cleanKey, companyOfKey, aiKeyInPage, pageHasAI, lastFour, DAILY_DEFAULT } from "../cloudflare-lib/aiCompanies.js";
import { cleanBase, chatModels, whyNot, problemText, turnsOf, cleanModel, forgetSiteKeys, keyRow, openKey } from "../cloudflare-lib/siteaikeys.js";
import { onRequestPost as keysFn } from "../functions/api/apps/6a8b5eb7787b8a4d6a18f662/functions/site-ai-keys.js";
import { onRequestPost as aiFn } from "../functions/api/apps/6a8b5eb7787b8a4d6a18f662/functions/site-ai.js";
import { onRequestPost as varsFn } from "../functions/api/apps/6a8b5eb7787b8a4d6a18f662/functions/site-vars.js";
import { onRequestPost as siteHtml } from "../functions/api/apps/6a8b5eb7787b8a4d6a18f662/functions/get-site-html.js";
import { onRequestPost as chat } from "../functions/v1/site-chat.js";
import { onRequestPost as siteFetch } from "../functions/v1/site-fetch.js";
import { clientFor, sealClientSecret, configKey } from "../cloudflare-lib/siteauth.js";

let failed = 0;
const assert = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) { failed++; process.exitCode = 1; } };
const read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8").replace(/\r\n/g, "\n");

const sq = new DatabaseSync(":memory:");
sq.exec(read("db/schema.sql"));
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
const store = new Map(), meta = new Map();
const KV = {
  async get(k, type) { const v = store.get(k); if (v == null) return null; return (typeof type === "string" ? type : type && type.type) === "json" ? JSON.parse(v) : v; },
  async getWithMetadata(k, type) { return { value: await KV.get(k, type), metadata: meta.get(k) || null }; },
  async put(k, v, o) { store.set(k, String(v)); if (o && o.metadata) meta.set(k, o.metadata); },
  async delete(k) { store.delete(k); meta.delete(k); },
  async list({ prefix = "" } = {}) { return { keys: [...store.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true }; },
};
let counts = new Map(); // the rate limits' counters
globalThis.caches = { default: { match: async (r) => (counts.has(r.url) ? new Response(counts.get(r.url)) : undefined), put: async (r, res) => { counts.set(r.url, await res.text()); } } };
const env = { DB: db, PUBLISHED_HTML: KV, GOOGLE_CLIENT_SECRET: "a-secret-only-for-this-test", SITE_AUTH_KEY: "another" };
useOwnDb(db);

const sys = { system: true };
const mk = (email, role = "user") => create(db, "User", sys, { email, full_name: email.split("@")[0], role });
const tokenFor = async (uid) => {
  const t = "nx_" + [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, "0")).join("");
  sq.prepare("INSERT INTO sessions (token_hash, user_id, expires) VALUES (?, ?, ?)").run(await sha(t), uid, Date.now() + 86400000);
  return t;
};
const ann = await mk("ann@site.com"), bob = await mk("bob@site.com"), boss = await mk("boss@site.com", "admin");
const annT = await tokenFor(ann.id), bobT = await tokenFor(bob.id), bossT = await tokenFor(boss.id);
const put = (id, by, data) => sq.prepare("INSERT INTO rows VALUES ('PublishedSite', ?, ?, ?, ?, ?)").run(id, by, "2026-12-01T00:00:00.000Z", "2026-12-01T00:00:00.000Z", JSON.stringify(data));
const PAGE = "<!doctype html><html><head><title>Bakery</title></head><body><p>Hi</p><script>NebuluxAI.chat('hello')</script></body></html>";
for (const [id, who, name] of [["s1", ann, "bakery"], ["s2", bob, "bobs"]]) { put(id, who.id, { name }); await KV.put(kvKey("site", name), PAGE, { metadata: { owner: who.id } }); }

// ---- pretend companies. Keys are put together here so nothing in this file looks like a real one.
const tail = "a1B2c3D4e5F6".repeat(4);
const KEY = {
  openai: "sk-" + "proj-" + tail, anthropic: "sk-" + "ant-" + "api03-" + tail, gemini: "AI" + "za" + tail.slice(0, 35), groq: "gs" + "k_" + tail, openrouter: "sk-" + "or-" + "v1-" + tail,
  mistral: "m" + tail.slice(0, 31), deepseek: "sk-" + "0123456789abcdef".repeat(2), xai: "xa" + "i-" + tail, together: "0f".repeat(32), perplexity: "pp" + "lx-" + tail, cohere: "C" + tail.slice(0, 39), other: "own-" + tail,
};
const hostOf = { "api.openai.com": "openai", "api.anthropic.com": "anthropic", "generativelanguage.googleapis.com": "gemini", "api.groq.com": "groq", "openrouter.ai": "openrouter", "api.mistral.ai": "mistral", "api.deepseek.com": "deepseek", "api.x.ai": "xai", "api.together.xyz": "together", "api.perplexity.ai": "perplexity", "api.cohere.ai": "cohere", "api.cohere.com": "cohere", "ai.example.org": "other" };
const LIST = {
  openai: { data: [{ id: "gpt-9", created: 9 }, { id: "gpt-9-mini", created: 10 }, { id: "gpt-9-2026-01-01", created: 9 }, { id: "gpt-image-3", created: 11 }, { id: "text-embedding-9", created: 5 }, { id: "gpt-9-pro", created: 9 }, { id: "gpt-3.5-turbo-instruct", created: 2 }] },
  anthropic: { data: [{ id: "claude-opus-5-6", display_name: "Claude Opus 5.6" }, { id: "claude-haiku-4-5", display_name: "Claude Haiku 4.5" }] },
  gemini: { data: [{ id: "models/gemma-9" }, { id: "models/gemini-3.6-flash" }, { id: "models/gemini-3.8-flash" }, { id: "models/gemini-embedding-1" }] },
  groq: { data: [{ id: "llama-9", created: 1 }, { id: "whisper-large-v3", created: 2 }] },
  mistral: { data: [{ id: "mistral-small", created: 1, type: "base", capabilities: { completion_chat: true } }, { id: "mistral-embed", created: 2 }, { id: "mistral-x", created: 3, capabilities: { completion_chat: false } }] },
  deepseek: { data: [{ id: "deepseek-chat" }] }, xai: { data: [{ id: "grok-9", created: 1 }, { id: "grok-imagine-1", created: 2 }] },
  together: [{ id: "a/chatty", type: "chat", display_name: "Chatty" }, { id: "a/painter", type: "image" }], cohere: { models: [{ name: "command-z", endpoints: ["chat"] }] }, other: { data: [{ id: "house-model" }] },
};
const asked = []; // every call to a company: { company, url, key, body }
let mood = {}; // company -> a Response maker, to pretend trouble
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(String(url)), company = hostOf[u.hostname], h = new Headers(init.headers);
  if (!company) throw new Error("unexpected fetch " + u);
  const key = h.get("x-api-key") || (h.get("authorization") || "").replace(/^Bearer /, "");
  const body = init.body ? JSON.parse(init.body) : null;
  asked.push({ company, url: String(url), key, body, headers: h, redirect: init.redirect });
  if (mood[company]) return mood[company](body, key);
  const J = (o, status = 200) => new Response(JSON.stringify(o), { status });
  if (key !== KEY[company]) {
    // As the real ones do: some repeat part of the key.
    if (company === "gemini") return J({ error: { code: 400, message: "Please pass a valid API key" } }, 400);
    if (company === "xai") return J({ error: "Incorrect API key provided: " + key }, 400);
    return J({ error: { message: `Incorrect API key provided: ${key}. You can find your API key…` } }, 401);
  }
  if (company === "openrouter" && u.pathname === "/api/v1/key") return J({ data: { label: "k" } });
  if (/\/models$/.test(u.pathname)) return company === "perplexity" ? J({}, 404) : J(LIST[company]);
  if (company === "perplexity" && body.model === "nebulux-key-check") return J({ error: { message: "Invalid model 'nebulux-key-check'. Permitted models can be found in the documentation" } }, 400);
  if (company === "anthropic") return J({ stop_reason: "end_turn", content: [{ type: "thinking", thinking: "" }, { type: "text", text: `Hi from ${body.model}` }] });
  return J({ choices: [{ finish_reason: "stop", message: { role: "assistant", content: `<think>hmm</think>Hi from ${body.model}` } }] });
};

const everything = () => JSON.stringify([...store.entries()]) + JSON.stringify(sq.prepare("SELECT * FROM site_ai_keys").all());
const ever = new Set(Object.values(KEY)); // every key used below
const leaks = (text) => [...ever].filter((k) => String(text).includes(k) || String(text).includes(k.slice(-14)));
let said = ""; // everything the server ever answered
const run = async (fn, token, body, headers = {}) => {
  const res = await fn({ request: new Request("https://nebuluxai.com/x", { method: "POST", headers: { "content-type": "application/json", ...(token ? { authorization: "Bearer " + token } : {}), ...headers }, body: JSON.stringify(body) }), env, waitUntil: () => {} });
  const text = await res.text();
  said += text;
  let data = {};
  try { data = JSON.parse(text); } catch {}
  return { status: res.status, ...data };
};
const keys = (body, token = annT) => run(keysFn, token, { site: "bakery", ...body });
const visitor = (text, { site = "bakery", origin = "https://bakery.nebuluxai.com", ip = "1.1.1.1" } = {}) => run(chat, null, { site, messages: typeof text === "string" ? [{ role: "user", content: text }] : text }, { ...(origin ? { origin } : {}), "cf-connecting-ip": ip });

// ---- who may
assert((await keys({}, null)).status === 401, "nobody without an account");
let r = await keys({});
assert(r.status === 200 && r.on === false && r.using === null && r.keys.length === 0, "a website starts with no keys");
assert((await keys({ action: "add", company: "openai", key: KEY.openai }, bobT)).status === 403 && asked.length === 0, "someone else can't add keys to it");
assert((await keys({}, bossT)).status === 403, "not even an admin sees the owner's keys");
assert((await keys({ site: "nothing" })).status === 409, "it has to be published first");

// ---- adding one
r = await keys({ action: "add", name: "Bakery chat", company: "openai", key: ` "${KEY.openai}" ` });
assert(r.status === 200 && r.keys.length === 1 && r.keys[0].name === "Bakery chat" && r.keys[0].company === "openai" && r.added === r.keys[0].id, "a key is added with the name they chose");
assert(r.keys[0].lastFour === KEY.openai.slice(-4) && !("sealed" in r.keys[0]) && r.keys[0].daily === DAILY_DEFAULT, "the list has its last four characters, not the key");
assert(r.models.map((m) => m.id).join() === "gpt-9-mini,gpt-9", "and the chat models it can use, newest first (no picture, voice, dated or answers-only ones): " + r.models.map((m) => m.id).join());
const first = r.added;
const saved = sq.prepare("SELECT * FROM site_ai_keys").get();
assert(/^s1\.g\.[\w-]{60,}$/.test(saved.sealed) && leaks(everything()).length === 0, "it's kept sealed: neither the database nor KV has it in plain text");
assert((await openKey(env, saved)) === KEY.openai && (await openKey(env, { ...saved, site: "bobs" })) === null && (await openKey(env, { ...saved, user_id: bob.id })) === null && (await openKey(env, { ...saved, id: "x" })) === null, "and opens only for its own website, owner and row");
assert(asked.every((c) => c.company === "openai" && c.redirect === "manual"), "it only went to its own company, which can't send it on somewhere else");

// ---- what can't be added
const before = asked.length;
for (const [body, want] of [
  [{ company: "openai", key: "" }, /Paste your API key/],
  [{ company: "openai", key: "hello there friend" }, /doesn't look like an API key/],
  [{ company: "nobody", key: KEY.openai }, /Pick the AI company/],
  [{ company: "constructor", key: KEY.openai }, /Pick the AI company/],
  [{ company: "openai", key: KEY.anthropic }, /That key is from Anthropic. Pick Anthropic/],
  [{ company: "other", url: "https://ai.example.org/v1", key: KEY.openai }, /That key is from OpenAI/],
  [{ company: "other", url: "http://ai.example.org", key: KEY.other }, /Only https/],
  [{ company: "other", url: "https://10.0.0.1/v1", key: KEY.other }, /Only https/],
  [{ company: "other", url: "https://nebuluxai.com/v1", key: KEY.other }, /Only https/],
  [{ company: "other", url: "https://api.groq.com/openai/v1", key: KEY.other }, /That's Groq's address/],
  [{ company: "other", url: "hello", key: KEY.other }, /Type the web address/],
  [{ company: "openai", key: KEY.openai, name: "bakery CHAT" }, /already have a key with that name/],
  [{ company: "openai", key: KEY.openai, name: KEY.openai.slice(0, 30) }, /looks like the key itself/],
  [{ company: "openai", key: KEY.openai, name: "x".repeat(41) }, /up to 40 characters/],
]) {
  const a = await keys({ action: "add", ...body });
  assert(a.status === 400 && want.test(a.error), `refused: ${want.source} (${a.error})`);
}
assert(asked.length === before, "and none of those was sent anywhere");
r = await keys({ action: "add", company: "openai", key: KEY.openai.slice(0, -3) + "zzz" });
assert(r.status === 400 && /OpenAI says this key is wrong/.test(r.error) && !/zzz|sk-/.test(r.error), "a wrong key isn't saved, and the company's own words (with part of the key) aren't passed on: " + r.error);
r = await keys({ action: "add", company: "xai", key: KEY.xai + "9" });
assert(/xAI says this key is wrong/.test(r.error), "xAI's 400 is understood as a wrong key");
mood.openai = () => new Response("oops", { status: 503 });
r = await keys({ action: "add", company: "openai", key: KEY.openai });
assert(r.status === 400 && /very busy|isn't answering/.test(r.error), "a company that's down: try again, not saved");
mood = {};
assert((await keys({})).keys.length === 1, "still one key");

// ---- using it
r = await keys({ action: "use", id: first });
assert(r.status === 400 && /Pick a model first/.test(r.error), "a model has to be picked first");
assert((await keys({ action: "set", id: first, model: "bad model name!" })).status === 400 && (await keys({ action: "set", id: first, model: KEY.openai })).status === 400, "a model name is a model name");
r = await keys({ action: "set", id: first, model: "gpt-9-mini" });
assert(r.keys[0].model === "gpt-9-mini", "the owner picks the model");
r = await visitor("When do you open?");
assert(r.status === 403 && /isn't turned on/.test(r.error), "until it's turned on, visitors get no answer");
r = await keys({ action: "use", id: first });
assert(r.status === 200 && r.on && r.using === first && r.said === "Hi from gpt-9-mini", "Use for visitors tries it with a short question, then turns it on: " + r.said);
await run(aiFn, annT, { site: "bakery", action: "set", on: true, model: "nebula", instructions: "We open at 8." });
let ai = await run(aiFn, annT, { site: "bakery" });
assert(ai.on && ai.using === first && ai.instructions === "We open at 8." && ai.keys[0].name === "Bakery chat", "saving the AI page's settings keeps the key that answers");
asked.length = 0;
r = await visitor([{ role: "assistant", content: "Hello!" }, { role: "user", content: "Hi" }, { role: "user", content: "When do you open?" }]);
assert(r.status === 200 && r.content === "Hi from gpt-9-mini" && Object.keys(r).join() === "status,content", "a visitor's question is answered with it, and they get only the answer (no thinking)");
const c0 = asked[0];
assert(asked.length === 1 && c0.key === KEY.openai && c0.body.max_completion_tokens === 4000 && !("max_tokens" in c0.body) && c0.body.messages[0].role === "system" && /We open at 8\./.test(c0.body.messages[0].content) && /13 or older/.test(c0.body.messages[0].content), "the company gets the owner's instructions and the question");
assert(c0.body.messages.length === 2 && c0.body.messages[1].content === "Hi\n\nWhen do you open?", "the conversation starts with the visitor and takes turns");
assert(!/bakery|1\.1\.1\.1|ann@/i.test(JSON.stringify(c0.body.messages.slice(1))) && !JSON.stringify([...c0.headers]).includes("1.1.1.1"), "nothing about who's asking goes along");
r = (await keys({})).keys[0];
assert(r.today === 1 && r.used, "the dashboard counts today's answers (tests don't count)");

// ---- only on the website itself
for (const origin of ["https://evil.example", "https://bobs.nebuluxai.com", "http://bakery.nebuluxai.com", "null", ""]) assert((await visitor("hi", { origin })).status === 403, `no answers for ${origin || "a call without a page"}`);
await KV.put("domain:www.annsbakery.com", JSON.stringify({ site: "bakery", owner: ann.id }));
assert((await visitor("hi", { origin: "https://www.annsbakery.com" })).status === 200, "the website's own domain works too");

// ---- trouble: the owner reads why, visitors don't
for (const [make, want, status] of [
  [() => new Response(JSON.stringify({ error: { message: "You exceeded your current quota", code: "insufficient_quota" } }), { status: 429 }), /no credit left/, 503],
  [() => new Response(JSON.stringify({ error: { message: "Incorrect API key provided: " + KEY.openai } }), { status: 401 }), /wrong or was turned off/, 503],
  [() => new Response(JSON.stringify({ error: { message: "The model `gpt-9-mini` does not exist or you do not have access to it.", code: "model_not_found" } }), { status: 404 }), /doesn't let this key use "gpt-9-mini"/, 503],
  [() => new Response(JSON.stringify({ error: { message: "Rate limit reached" } }), { status: 429 }), /reached a limit/, 429],
]) {
  mood.openai = make;
  r = await visitor("hi", { ip: "2.2.2.2" });
  const k = (await keys({})).keys[0];
  assert(r.status === status && /isn't available right now|busy right now/.test(r.error) && !/OpenAI|key|quota|model/i.test(r.error), "visitors only hear that it isn't available: " + r.error);
  assert(want.test(k.problem) && k.today === 2, "the owner reads why, and it doesn't use up one of the day's answers: " + k.problem);
}
mood.openai = () => { throw new Error("network"); };
r = await visitor("hi", { ip: "2.2.2.2" });
assert(r.status === 503 && /reached a limit/.test((await keys({})).keys[0].problem), "a company that's down for a moment isn't kept as the key's problem");
mood = {};
await visitor("hi", { ip: "2.2.2.2" });
assert((await keys({})).keys[0].problem === "", "the next answer that works clears it");

// ---- limits
const day = new Date().toISOString().slice(0, 10);
await keys({ action: "set", id: first, daily: 50 });
sq.prepare("UPDATE site_ai_keys SET n = 48, day = ? WHERE id = ?").run(day, first);
const many = await Promise.all([1, 2, 3, 4, 5].map((i) => visitor("hi", { ip: "3.3.3." + i })));
assert(many.filter((x) => x.status === 200).length === 2 && many.filter((x) => x.status === 429 && /all its answers for today/.test(x.error)).length === 3, "five visitors at once can't go over the day's limit together");
assert((await keys({})).keys[0].today === 50, "the count stops at the limit");
sq.prepare("UPDATE site_ai_keys SET day = '2026-01-01' WHERE id = ?").run(first);
assert((await visitor("hi", { ip: "3.3.3.9" })).status === 200 && (await keys({})).keys[0].today === 1, "and starts again the next day");
assert((await keys({ action: "set", id: first, daily: 999999 })).keys[0].daily === DAILY_DEFAULT, "only the offered limits can be picked");
counts = new Map();
let ok = 0;
for (let i = 0; i < 10; i++) if ((await visitor("hi", { ip: "4.4.4.4" })).status === 200) ok++;
assert(ok === 8, "one visitor gets 8 answers a minute: " + ok);
counts = new Map();

// ---- offline websites
const siteRow = (data) => sq.prepare("UPDATE rows SET data = ? WHERE id = 's1'").run(JSON.stringify({ name: "bakery", ...data }));
siteRow({ hidden: true });
assert((await visitor("hi")).status === 403, "unpublished: its AI doesn't answer");
siteRow({});
await KV.put(blockedKey("site", "bakery"), "2026-12-26");
assert((await visitor("hi")).status === 403, "taken down: it doesn't either");
await KV.delete(blockedKey("site", "bakery"));
await applyGrant(KV, ann.id, { banned: true });
assert((await visitor("hi")).status === 403, "its owner's account is blocked: nor then");
assert((await keys({ action: "add", company: "groq", key: KEY.groq })).status === 403, "and a blocked account can't add keys");
await applyGrant(KV, ann.id, { banned: false });
assert((await visitor("hi")).status === 200, "back online, it answers again");

// ---- every company
for (const company of COMPANY_IDS.filter((c) => c !== "openai")) {
  counts = new Map(); asked.length = 0;
  r = await keys({ action: "add", company, key: KEY[company], ...(company === "other" ? { url: "https://ai.example.org/v1/chat/completions" } : {}) });
  assert(r.status === 200 && r.added && r.keys.find((k) => k.id === r.added).name === `${company === "other" ? "AI" : COMPANIES[company].name} key`, `${company}: added, with a name of its own when none is typed` + (r.error ? " (" + r.error + ")" : ""));
  const id = r.added, model = (r.models[0] || {}).id || (COMPANIES[company].models || [])[0];
  assert(!!model, `${company}: the models to pick from: ${r.models.map((m) => m.id).join(", ") || (COMPANIES[company].models || []).join(", ")}`);
  await keys({ action: "set", id, model });
  r = await keys({ action: "use", id });
  assert(r.using === id && r.said === `Hi from ${model}`, `${company}: answers (${r.said || r.error})`);
  r = await visitor("Hello", { ip: "5.5.5.5" });
  assert(r.content === `Hi from ${model}` && asked.every((c) => c.company === company && c.key === KEY[company]), `${company}: visitors' questions go there, and only there`);
  const last = asked[asked.length - 1];
  if (company === "anthropic") {
    assert(last.headers.get("anthropic-version") === "2023-06-01" && !last.headers.get("authorization") && typeof last.body.system === "string" && last.body.max_tokens === 4000 && last.body.messages[0].role === "user" && last.body.output_config.effort === "low" && !("temperature" in last.body), "anthropic: asked its own way");
    await keys({ action: "set", id, model: "claude-haiku-4-5" });
    await visitor("Hello", { ip: "5.5.5.6" });
    assert(!("output_config" in asked[asked.length - 1].body), "anthropic: older models aren't sent a setting they don't know");
    mood.anthropic = () => new Response(JSON.stringify({ stop_reason: "refusal", content: [] }), { status: 200 });
    assert(/can't help with that/.test((await visitor("something bad", { ip: "5.5.5.7" })).content), "anthropic: when Claude declines, the visitor gets a kind sentence");
    mood = {};
  } else assert(last.body.max_tokens === 4000 && last.url.endsWith("/chat/completions"), `${company}: asked the usual way`);
  if (company === "other") assert(last.url === "https://ai.example.org/v1/chat/completions", "other: the address they typed, tidied up");
  if (company !== "cohere") await keys({ action: "delete", id });
}
counts = new Map();

// ---- names, a new key, deleting
r = await keys({});
assert(r.keys.length === 2, "deleted ones are gone from the list");
const second = r.keys[1].id;
assert((await keys({ action: "set", id: second, name: "Bakery chat" })).status === 400 && (await keys({ action: "set", id: second, name: "  " })).status === 400, "renaming: not to a name that's taken, and not to nothing");
r = await keys({ action: "set", id: second, name: "  Weekend\n key " });
assert(r.keys[1].name === "Weekend key", "a key can be renamed");
KEY.openai = "sk-" + "proj-" + "Z9y8X7w6V5u4".repeat(4);
ever.add(KEY.openai);
r = await keys({ action: "replace", id: first, key: KEY.openai });
assert(r.status === 200 && r.keys[0].name === "Bakery chat" && r.keys[0].model === "gpt-9-mini" && r.keys[0].lastFour === "V5u4" && leaks(everything()).length === 0, "New key keeps the name and the model");
assert(/Add it as a new key instead/.test((await keys({ action: "replace", id: first, key: KEY.groq })).error), "a key from another company is a new key");
r = await keys({ action: "models", id: first });
assert(r.models.length === 2 && !r.keys, "its models can be looked up again");
await keys({ action: "use", id: first });
assert((await keys({ action: "delete", id: first }, bobT)).status === 403 && (await run(keysFn, bobT, { site: "bobs", action: "delete", id: first })).status === 404, "nobody else can delete it, not even through their own website");
r = await keys({ action: "stop" });
assert(!r.on && r.using === first && (await visitor("hi")).status === 403, "it can be stopped");
await keys({ action: "use", id: first });
r = await keys({ action: "delete", id: first });
assert(!r.on && r.using === null && r.keys.length === 1, "deleting the key that answers turns the website's AI off");
asked.length = 0;
assert((await visitor("hi")).status === 403 && asked.length === 0, "it never switches to the owner's API balance by itself");

// ---- Nebulux AI or an own key
r = await run(aiFn, annT, { site: "bakery", action: "set", on: true, model: "nebulux-ai", instructions: "" });
assert(r.status === 400 && /or use your own AI key/.test(r.error), "without a key it still needs the API agreement");
await keys({ action: "set", id: second, model: "command-z" });
await keys({ action: "use", id: second });
r = await run(aiFn, annT, { site: "bakery", action: "set", on: true, source: "nebulux", model: "nebulux-ai", instructions: "" });
assert(r.status === 200 && r.using === null && r.on === false, "back to Nebulux AI without an agreement: their key stops, and nothing is charged");
await agree(db, ann.id);
r = await run(aiFn, annT, { site: "bakery", action: "set", on: true, model: "nebulux-ai", instructions: "" });
assert(r.on && r.using === null, "with the agreement Nebulux AI can answer");
asked.length = 0;
assert((await visitor("hi")).status === 503 && asked.length === 0, "and with an empty balance it says it isn't available, without using a key");
r = await run(aiFn, bossT, { site: "bakery" });
assert(r.status === 200 && r.mine === false && r.keys.length === 0 && !JSON.stringify(r).includes("Weekend"), "an admin looking at the AI page doesn't see the keys' names");

// ---- too many
for (let i = 0; i < 9; i++) { counts = new Map(); await keys({ action: "add", company: "groq", key: KEY.groq }); }
r = await keys({ action: "add", company: "groq", key: KEY.groq });
assert((await keys({})).keys.length === 10 && r.status === 400 && /up to 10 AI keys/.test(r.error), "up to 10 keys for a website");
assert((await keys({})).keys.map((k) => k.name).includes("Groq key 9"), "names given to them stay different");
counts = new Map();
let limited = 0;
for (let i = 0; i < 45; i++) if ((await keys({ action: "models", id: second })).status === 429) limited++;
assert(limited === 5, "trying keys is limited to 40 times an hour");
counts = new Map();

// ---- never in the page, the answers or a data download
const page = await run(siteHtml, null, { name: "bakery", serve: true });
assert(/window\.NebuluxAI=/.test(page.html) && leaks(page.html).length === 0 && !/Weekend|Groq|sealed|s1\./.test(page.html), "the page visitors get has no key, and not even their names");
const mine = await accountData(env, ann, "free");
assert(mine.websiteAiKeys.length === 10 && mine.websiteAiKeys[0].name === "Weekend key" && mine.websiteAiKeys[0].website === "bakery.nebuluxai.com" && leaks(JSON.stringify(mine)).length === 0 && !JSON.stringify(mine).includes("s1.g."), "Download my data lists them, without the keys");
assert(leaks(said).length === 0 && !/s1\.[kgh]\./.test(said), "in all of this no answer ever had a key in it, sealed or not");
assert(leaks(everything()).length === 0, "and nothing was ever saved in plain text");
assert(ACCOUNT_TABLES.some(([t, c]) => t === "site_ai_keys" && c === "user_id"), "deleting the account deletes them");
await forgetSiteKeys(db, "bakery");
assert(sq.prepare("SELECT COUNT(*) AS n FROM site_ai_keys").get().n === 0 && /forgetSiteKeys\(db, name\)/.test(read("cloudflare-lib/pagecleanup.js")), "deleting the website deletes them");

// ---- a changed secret on Cloudflare
await keys({ action: "add", company: "groq", key: KEY.groq, name: "Old" });
r = await keys({});
await keys({ action: "set", id: r.keys[0].id, model: "llama-9" });
const was = env.GOOGLE_CLIENT_SECRET;
env.GOOGLE_CLIENT_SECRET = "changed";
r = await keys({ action: "test", id: r.keys[0].id });
assert(r.status === 400 && /can't be opened any more/.test(r.error) && /can't be opened/.test(r.keys[0].problem), "if our own secret changes, the owner is asked to paste the key again");
env.GOOGLE_CLIENT_SECRET = "";
r = await keys({ action: "add", company: "groq", key: KEY.groq, name: "New" });
assert(r.status === 500 && (await keys({})).keys.length === 1, "without a secret to seal with, a key is never saved plain");
env.GOOGLE_CLIENT_SECRET = was;

// ---- publishing a page with a key in it
const pub = (html, kind = "site", name = "newone") => run(({ request }) => publish({ request, env, waitUntil: () => {} }, kind, { name, html, extra: {} }), annT, {});
await KV.put(`terms:${ann.id}`, JSON.stringify({ version: (await import("../cloudflare-lib/legalDate.js")).LEGAL_VERSION, at: new Date().toISOString() }));
const withKey = (k) => PAGE.replace("NebuluxAI.chat('hello')", `fetch("https://api.openai.com/v1/chat/completions",{headers:{Authorization:"Bearer ${k}"}})`);
r = await pub(withKey(KEY.openai));
assert(r.status === 422 && r.aiKey === true && /has an AI key from OpenAI in its code/.test(r.error) && /AI API/.test(r.error) && leaks(r.error).length === 0, "a page with an AI key in its code isn't published: " + r.error);
r = await pub(withKey(KEY.groq), "game", "newgame");
assert(r.status === 422 && !/AI API/.test(r.error), "nor a game");
assert((await pub(PAGE)).status === 200, "the same page without it is");
for (const k of ["openai", "anthropic", "groq", "openrouter", "xai", "perplexity", "deepseek"]) assert(!!aiKeyInPage(withKey(KEY[k])), `a ${k} key in a page is spotted`);
assert(aiKeyInPage(`x("${KEY.gemini}")`) === "" && aiKeyInPage(`fetch("https://generativelanguage.googleapis.com/v1beta?key=${KEY.gemini}")`) === "Google", "a Google key counts when it's used for Gemini, not for maps");
for (const t of ['<div class="sk-cube-grid-animation-delay-first-element-of-the-list-9 sk-circle12">', "sk-your-api-key-here-replace-this-1234567890-with-yours", "sk-" + "x1".repeat(30), "Authorization: Bearer sk-...", "data:image/png;base64," + "A1b2".repeat(40)]) assert(aiKeyInPage(t) === "", "not a key: " + t.slice(0, 50));

// ---- the small parts
assert(["export OPENAI_API_KEY='" + KEY.openai + "';", "Bearer " + KEY.openai, "`" + KEY.openai + "`"].every((k) => cleanKey(k) === KEY.openai), "however it was copied");
assert(cleanKey("a b c d e f g h") === "" && cleanKey("key\nwith-a-line") === "" && cleanKey("short") === "" && cleanKey("k€y-is-not-ascii") === "", "not a key at all");
assert(companyOfKey("sk-" + "a".repeat(48)) === "" && companyOfKey(KEY.gemini) === "gemini", "a plain sk- key doesn't say whose it is");
assert(lastFour("0123456789") === "", "a very short key doesn't show its end");
for (const [u, want] of [["https://x.example.com/v1/", "https://x.example.com/v1"], ["https://x.example.com/v1/models", "https://x.example.com/v1"], ["https://x.example.com", "https://x.example.com"], ["https://x.example.com/v1/chat/completions?a=1", "https://x.example.com/v1"]]) assert(cleanBase(u).base === want, `${u} -> ${want}`);
for (const u of ["https://localhost/v1", "https://user:pass@x.example.com", "https://x.example.com:8443", "https://[::1]/", "https://a.workers.dev/v1", "https://metadata.google.internal/", "ftp://x.example.com", "https://intranet/"]) assert(!!cleanBase(u).error, `not allowed: ${u}`);
assert(turnsOf([{ role: "assistant", content: "x" }]).length === 0 && turnsOf([{ role: "user", content: "a" }, { role: "assistant", content: "b" }]).length === 0, "there has to be a question at the end");
const long = turnsOf(Array.from({ length: 12 }, (_, i) => ({ role: i % 2 ? "user" : "assistant", content: String.fromCharCode(97 + i).repeat(4000) })));
assert(long.reduce((n, t) => n + t.content.length, 0) <= 12000 && long[0].role === "user" && /^l+$/.test(long[long.length - 1].content) && long.length === 3, "a long conversation is cut to its latest part, so nobody can run up the owner's bill with it");
assert(cleanModel("models/gemini-3.8-flash") === "gemini-3.8-flash" && cleanModel("meta-llama/Llama-4:free") === "meta-llama/Llama-4:free" && cleanModel("<b>") === "", "model names");
for (const [s, d, want] of [[402, null, "credit"], [401, { e: "insufficient_quota" }, "credit"], [400, { error: { message: "Your credit balance is too low to access the Anthropic API." } }, "credit"], [403, { error: "Your newly created team doesn't have any credits yet." }, "credit"], [403, { error: "forbidden" }, "key"], [529, {}, "busy"], [302, null, "down"], [500, null, "down"], [0, null, "down"], [400, { m: "maximum context length" }, "refused"]]) assert(whyNot({ status: s, data: d }) === want, `${s} ${JSON.stringify(d)} means ${want} (${whyNot({ status: s, data: d })})`);
assert(COMPANY_IDS.every((c) => ["key", "credit", "model", "limit", "busy", "down", "empty", "refused", "open"].every((w) => problemText(w, c, "m").length > 20 && !/undefined/.test(problemText(w, c, "m")))), "every problem has words for every company");
assert(chatModels("openai", { error: 1 }).length === 0 && chatModels("groq", null).length === 0 && chatModels("other", "<html>").length === 0, "an odd list is just empty");
assert(pageHasAI(PAGE) && pageHasAI('fetch("https://api.anthropic.com/v1/messages")') && !pageHasAI("<h1>AI and art</h1>") && !pageHasAI(null), "which websites have AI in them");

// ---- Variables' secrets and the own Google sign-in are sealed as well
const sv = (body) => run(varsFn, annT, { site: "bakery", ...body });
await KV.put("sitevars:bakery", JSON.stringify({ vars: [{ name: "OLD", type: "secret", value: "plain-old-secret" }, { name: "PHONE", type: "text", value: "555" }] }));
const send = async (name) => { asked.length = 0; await run(siteFetch, null, { site: "bakery", url: "https://ai.example.org/v1/models", headers: { Authorization: `Bearer {{${name}}}` } }); return asked[0].key; };
assert((await send("OLD")) === "plain-old-secret", "a secret saved before still works");
r = await sv({ action: "set", name: "API_KEY", type: "secret", value: "fresh-new-secret" });
assert(r.vars.length === 3 && r.vars.every((v) => v.type === "text" || (v.value === "" && v.set && !v.sealed)) && !/plain-old-secret|fresh-new-secret/.test(store.get("sitevars:bakery")), "saving seals it, and the old ones with it");
assert((await send("API_KEY")) === "fresh-new-secret" && (await send("OLD")) === "plain-old-secret", "and they still work in requests");
assert(JSON.parse(store.get("sitevars:bakery")).vars.find((v) => v.name === "PHONE").value === "555", "text ones stay as they are");
await sv({ action: "delete", name: "OLD" });
assert((await send("API_KEY")) === "fresh-new-secret" && (await sv({})).vars.length === 2, "deleting one leaves the others working");
await KV.put(configKey("bakery"), JSON.stringify({ clientId: "me.apps.googleusercontent.com", clientSecret: "plain-google-secret" }));
assert((await clientFor(env, "bakery")).secret === "plain-google-secret", "an own Google sign-in saved before still works");
const sealed = await sealClientSecret(env, "bakery", "new-google-secret");
await KV.put(configKey("bakery"), JSON.stringify({ clientId: "me.apps.googleusercontent.com", clientSecret: sealed }));
assert(!sealed.includes("google") && (await clientFor(env, "bakery")).secret === "new-google-secret" && (await clientFor({ ...env, GOOGLE_CLIENT_SECRET: "x", GOOGLE_CLIENT_ID: "nx" }, "bakery")).id === "nx", "a new one is sealed; if it can't be opened, Nebulux's own sign-in is used");
assert(/clientSecret: await sealClientSecret\(/.test(read("functions/api/apps/6a8b5eb7787b8a4d6a18f662/functions/site-auth.js")), "and that's how it's saved");

console.log(failed ? `\n${failed} FAILED` : "\nall passed");
process.exit(failed ? 1 : 0);
