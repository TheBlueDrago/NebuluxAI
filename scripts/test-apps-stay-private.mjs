// Offline test: what we read from someone's connected apps goes only to Cloudflare's AI, never to Google (item 5 of the
// 2026-12-25 re-test). Gemini's free plan keeps what it's sent, and the Privacy Policy promises this under "Connected
// apps". A pretend Slack and a pretend Google; every request is written down. Run: node scripts/test-apps-stay-private.mjs
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
const here = (p) => new URL("../" + p, import.meta.url);
const F = "functions/api/apps/6a8b5eb7787b8a4d6a18f662/functions/chatCompletion.js";
const { TERMS_VERSION } = await import(here("cloudflare-lib/terms.js").href);
const { onRequestPost, orbitGenerate } = await import(here(F).href);
const { onRequestPost: orbitAi } = await import(here("functions/v1/orbit-ai.js").href);
const { seal } = await import(here("cloudflare-lib/seal.js").href);
const { forTheBrowser } = await import(here("cloudflare-lib/apps.js").href);
const { historyBlock, historyFromApps, withoutApps } = await import(here("src/lib/chatHistory.js").href);
let failed = 0;
const assert = (c, m) => {
  if (!c) {
    failed++;
    console.error("FAIL", m);
    process.exitCode = 1;
  } else console.log("ok", m);
};

const SECRET = "Practice moved to 5 PM, bring the blue folder";
const google = [], cloudflare = [];
globalThis.fetch = async (url, init = {}) => {
  const u = String(url);
  if (u.endsWith("/entities/User/me")) return new Response(JSON.stringify({ id: "u1", role: "admin" }));
  if (u.includes("generativelanguage")) {
    google.push(String(init.body));
    return new Response('data: {"candidates":[{"content":{"parts":[{"text":"from google"}]}}]}\n\n', { status: 200 });
  }
  if (/conversations\.list/.test(u)) return new Response(JSON.stringify({ ok: true, channels: [{ id: "C0GEN12345", name: "general", is_member: true }] }));
  if (/conversations\.history/.test(u)) return new Response(JSON.stringify({ ok: true, messages: [{ text: SECRET, ts: "1761800000.0001" }] }));
  return new Response("[]");
};
let cloudflareDown = false;
const AI = {
  run: async (model, body) => {
    cloudflare.push(body.messages.map((m) => m.content).join("\n"));
    if (cloudflareDown) throw new Error("3036: you have used up your daily free allocation");
    return new Response('data: {"response":"from cloudflare"}\n\ndata: [DONE]\n\n').body;
  },
};
const keys = { GEMINI_API_KEY: "g", GOOGLE_CLIENT_SECRET: "s", SLACK_CLIENT_ID: "a", SLACK_CLIENT_SECRET: "b" };
const sql = new DatabaseSync(":memory:");
sql.exec("CREATE TABLE orbit_connections (user_id TEXT, provider TEXT, refresh TEXT, email TEXT, status TEXT, scopes TEXT, at INTEGER)");
sql.prepare("INSERT INTO orbit_connections (user_id, provider, refresh, email) VALUES ('u1', 'slack', ?, 'Team Rocket')").run(await seal(keys, JSON.stringify({ a: "xoxp-1" }), "u1|slack"));
const stmt = (q, a = []) => ({
  bind: (...x) => stmt(q, x.map((v) => (v === undefined ? null : v))),
  first: async () => sql.prepare(q).get(...a) ?? null,
  all: async () => ({ results: sql.prepare(q).all(...a) }),
  run: async () => ({ meta: { changes: Number(sql.prepare(q).run(...a).changes) } }),
});
const DB = { prepare: (q) => stmt(q), batch: async (l) => Promise.all(l.map((s) => s.run())) };
const kv = { get: async (k) => (k.startsWith("terms:") ? { version: TERMS_VERSION, at: new Date().toISOString() } : k === "grant:u1" ? { plan: "pro", grantedAt: new Date().toISOString() } : null), put: async () => {}, delete: async () => {}, list: async () => ({ keys: [] }) };
const ask = async (body) => {
  google.length = cloudflare.length = 0;
  const jobs = [];
  const r = await onRequestPost({
    request: new Request("https://x/", { method: "POST", headers: { authorization: "Bearer t", "content-type": "application/json" }, body: JSON.stringify(body) }),
    env: { ...keys, DB, PUBLISHED_HTML: kv, AI },
    waitUntil: (p) => jobs.push(p),
  });
  const text = await r.text();
  await Promise.allSettled(jobs);
  const last = JSON.parse(text.trim().split("\n").at(-1));
  return { status: r.status, text, ...last, google: [...google], cloudflare: [...cloudflare] };
};

{
  const { appAccess } = await import(here("cloudflare-lib/apps.js").href);
  assert((await appAccess(keys, DB, "u1", "slack")).token === "xoxp-1", "(the pretend Slack is connected)");
}

let r = await ask({ prompt: "What's new in Slack?", question: "What's new in Slack?", model: "automatic", effort: "low" });
assert(r.content === "from cloudflare" && r.read?.[0] === "Slack" && r.cloudflare[0].includes(SECRET), "a question about a connected app: the app is read and Cloudflare's AI answers");
assert(!r.google.length, "Google isn't asked anything");
r = await ask({ prompt: "What's new in Slack?", question: "What's new in Slack?", model: "automatic", effort: "low", stream: true });
assert(/from cloudflare/.test(r.text) && r.read?.[0] === "Slack" && !r.google.length, "the same while the answer is being written out");
r = await ask({ prompt: "Conversation so far: " + SECRET + "\n\nLatest message:\nMake it shorter", question: "Make it shorter", model: "automatic", effort: "low", fromApps: true });
assert(r.content === "from cloudflare" && !r.google.length, "the next message, with that answer in the chat: Cloudflare's AI again");
r = await ask({ prompt: "Write a poem about the sea", question: "Write a poem about the sea", model: "automatic", effort: "low" });
assert(r.content === "from google" && !r.read && r.google.length === 1, "any other message still goes to Gemini");
cloudflareDown = true;
r = await ask({ prompt: "What's new in Slack?", question: "What's new in Slack?", model: "automatic", effort: "low" });
assert(r.status === 503 && r.busy === true && !r.google.length && /connected apps is busy/.test(r.error) && !JSON.stringify(r.error).includes(SECRET), "Cloudflare's AI is busy: it says so, and Google still isn't asked");
cloudflareDown = false;

// Nebulux Code with a browser: one or the other
r = await ask({ prompt: "What's new in Slack?", question: "What's new in Slack?", model: "claude-sonnet-5", effort: "low", browser: true });
assert(r.content === "from cloudflare" && !/```browser/.test(r.cloudflare[0]) && !r.google.length, "in Nebulux Code, an answer that read an app gets no browser to use");
r = await ask({ prompt: "Open slack.com and click Pricing", question: "Open slack.com and click Pricing", model: "claude-sonnet-5", effort: "low", browser: true });
assert(r.content === "from google" && !r.google.join("").includes(SECRET) && /browser/.test(r.google[0]), "and something to do on a website never reads the app");
assert(forTheBrowser("go to gmail.com") && forTheBrowser("press the blue button") && !forTheBrowser("What's new in my Gmail?") && !forTheBrowser("Do I have meetings today?"), "which is which");

// Too long for that AI: the middle goes, the question stays
r = await ask({ prompt: "x".repeat(90000) + "\nWhat's new in Slack?", question: "What's new in Slack?", model: "automatic", effort: "low" });
assert(r.content === "from cloudflare" && r.cloudflare[0].length < 75000 && r.cloudflare[0].includes(SECRET) && r.cloudflare[0].trimEnd().endsWith("What's new in Slack?"), "a very long chat is shortened in the middle, not refused");

// Nebulux Orbit, through its private link
google.length = cloudflare.length = 0;
let o = await orbitGenerate({ ...keys, AI }, "Them: From your apps: " + SECRET, 8000, { cloudflareOnly: true });
assert(o.text === "from cloudflare" && o.model === "workers-ai" && !google.length, "Orbit's answers about an app: the same");
const src = readFileSync(here("functions/v1/orbit-ai.js"), "utf8");
assert(typeof orbitAi === "function" && /cloudflareOnly = body\.fromApps === true \|\| \/\(\?:\^\|\\n\)\(\?:Them: \)\?From \(\?:your apps\|my /.test(src) && /\{ effort, cloudflareOnly, onDelta/.test(src), "and the link checks it once more by itself");

// What goes along with the next message
const chat = [
  { role: "user", content: "What's new in Slack?" },
  { role: "ai", content: SECRET, used: { read: ["Slack"] } },
  { role: "user", content: "Thanks" },
  { role: "ai", content: "Any time." },
];
assert(historyFromApps(chat) && historyBlock(chat).includes(SECRET), "a chat remembers which answers used an app");
// The next three questions can be about it. Their answers can repeat what the app said, so they're marked too (used.apps).
const more = (n) => Array.from({ length: n }, (_, i) => [{ role: "user", content: "and " + i }, { role: "ai", content: "It says " + SECRET, used: { apps: true } }]).flat();
const start = chat.slice(0, 2);
assert(historyFromApps(start) && historyFromApps([...start, ...more(2)]) && !historyFromApps([...start, ...more(3)]), "the three questions after an answer about an app go to Cloudflare's AI, the fourth doesn't");
const later = historyBlock([...start, ...more(3)]);
assert(!later.includes(SECRET) && later.split("to keep it private").length === 5 && /and 2/.test(later), "and then every answer that used an app is left out of what's sent, with no way to forget it (historyBlock does it)");
assert(historyBlock([...start, ...more(2)]).split(SECRET).length === 4, "while they're answered by Cloudflare's AI, they're all there");
assert(!historyFromApps([...chat, ...Array.from({ length: 12 }, (_, i) => ({ role: i % 2 ? "ai" : "user", content: "later " + i }))]), "after that the chat is like any other");
assert(!historyBlock(withoutApps(chat)).includes(SECRET) && /to keep it private/.test(historyBlock(withoutApps(chat))) && !historyFromApps(withoutApps(chat)), "while the AI uses a browser, that answer stays out");
const box = readFileSync(here("src/components/ChatBox.jsx"), "utf8"), code = readFileSync(here("src/components/CodePage.jsx"), "utf8"), cloud = readFileSync(here("functions/v1/cloud-chat.js"), "utf8");
assert(/const fromApps = historyFromApps\(messages\.slice\(0, before\)\)/.test(box) && /historyBlock\(hands \? withoutApps\(past\) : past\)/.test(code) && /const fromApps = !hands && historyFromApps\(past\)/.test(code), "the chat and Nebulux Code both work it out");
assert([box, code].every((s) => /\.\.\.\(fromApps \? \{ fromApps: true \} : \{\}\)/.test(s) && /\.\.\.\(fromApps \? \{ apps: true \} : \{\}\)/.test(s)), "both say so to the server, and mark the answer");
assert(/credits: \{ \.\.\.d\.credits, read: d\.read \}/.test(cloud) && /res\.credits\?\.read/.test(code), "a cloud session too");
console.log(failed ? `\n${failed} FAILED` : "\nall passed");
