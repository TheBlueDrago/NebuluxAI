// Offline test of Nebulux Orbit's AI link (functions/v1/orbit-ai.js, cloudflare-lib/servicelink.js): Orbit's server gets
// the same Gemini models as Nebulux AI (owner 2026-12-23: "the orbit ai ... is way dumber than nebulux ai"), and nobody
// without the private link code can use it. In-memory SQLite stands in for D1; Google is faked.
// Run: node scripts/test-orbit-link.mjs
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { onRequestPost as orbitAi, EFFORTS } from "../functions/v1/orbit-ai.js";
import { linkSecret, sameSecret, LINK_HEADER } from "../cloudflare-lib/servicelink.js";

let failed = 0;
const assert = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) failed++; };
function d1() {
  const sql = new DatabaseSync(":memory:");
  const stmt = (q, args = []) => ({
    bind: (...a) => stmt(q, a),
    first: async (col) => { const r = sql.prepare(q).get(...args); return r === undefined ? null : col ? r[col] : { ...r }; },
    all: async () => ({ results: sql.prepare(q).all(...args).map((r) => ({ ...r })) }),
    run: async () => (/^\s*(select|pragma)/i.test(q) ? { results: sql.prepare(q).all(...args) } : { meta: { changes: sql.prepare(q).run(...args).changes } }),
  });
  return { prepare: (q) => stmt(q), raw: sql };
}
const cache = new Map();
globalThis.caches = { default: { match: async (r) => (cache.has(r.url) ? new Response(cache.get(r.url)) : undefined), put: async (r, res) => cache.set(r.url, await res.text()) } };
let google = [], googleSays = "ok", aiCalls = 0;
globalThis.fetch = async (url, init = {}) => {
  const u = String(url);
  if (u.includes("generativelanguage.googleapis.com")) {
    google.push({ model: /models\/([^:]+):/.exec(u)[1], body: JSON.parse(init.body) });
    if (googleSays === "busy") return new Response('{"error":{"message":"overloaded"}}', { status: 503 });
    const chunks = ["Paris ", "is the ", "capital."].map((t) => `data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: t }] } }], usageMetadata: { totalTokenCount: 42 } })}\n\n`).join("");
    return new Response(chunks, { status: 200 });
  }
  throw new Error("unexpected fetch " + u);
};
const db = d1();
const waits = [];
const env = {
  DB: db,
  GEMINI_API_KEY: "g-test",
  AI: { run: async () => { aiCalls++; return new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode('data: {"response":"backup words"}\n\ndata: [DONE]\n\n')); c.close(); } }); } },
};
const call = async (headers, body) => {
  const res = await orbitAi({ request: new Request("https://nebuluxai.pages.dev/v1/orbit-ai", { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) }), env, waitUntil: (p) => waits.push(p) });
  const text = await res.text();
  await Promise.all(waits.splice(0));
  return { status: res.status, text, lines: text.split("\n").filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return {}; } }) };
};

// the link code: made once, kept, the same for both sides, never empty
const s1 = await linkSecret(db), s2 = await linkSecret(db);
assert(/^[0-9a-f]{64}$/.test(s1) && s1 === s2, "the link code is made once at random (64 hex characters) and then stays the same");
assert(sameSecret(s1, s2) && !sameSecret(s1, s1.slice(0, -1) + (s1.endsWith("0") ? "1" : "0")) && !sameSecret("", "") && !sameSecret(s1, ""), "codes are compared exactly, and an empty one never matches");
assert(db.raw.prepare("SELECT COUNT(*) AS n FROM service_links").get().n === 1, "one row in service_links");

// nobody else gets in
let r = await call({}, { prompt: "hi" });
assert(r.status === 401 && google.length === 0, "no code: refused, and Google isn't asked");
r = await call({ [LINK_HEADER]: "0".repeat(64) }, { prompt: "hi" });
assert(r.status === 401 && google.length === 0, "a wrong code: refused");
r = await call({ authorization: "Bearer " + s1 }, { prompt: "hi" });
assert(r.status === 401, "the code only works in its own header");

// Orbit's server gets Gemini, as it's written
r = await call({ [LINK_HEADER]: s1 }, { prompt: "What's the capital of France?", maxChars: 8000, effort: "medium" });
const text = r.lines.filter((l) => l.d).map((l) => l.d).join("");
const done = r.lines.find((l) => l.done);
assert(r.status === 200 && text === "Paris is the capital." && !!done, "with the code: the answer streams back in pieces, then done");
assert(google.length >= 1 && /^gemini-/.test(google[0].model), "it's Google's Gemini that answers (" + (google[0] && google[0].model) + ")");
assert(done && done.model && done.model !== "workers-ai", "done says which model answered");
assert(google[0] && google[0].body.generationConfig && google[0].body.generationConfig.thinkingConfig && google[0].body.generationConfig.thinkingConfig.thinkingLevel === "medium", "the plan's effort is used (medium thinks more than low)");
assert(google[0] && /Nebulux AI/.test(JSON.stringify(google[0].body.systemInstruction || "")), "Nebulux AI's safety rules go with it");
assert(EFFORTS.join() === "low,medium,high", "only low, medium and high efforts");
google = [];
r = await call({ [LINK_HEADER]: s1 }, { prompt: "hi", effort: "ultracode" });
assert(google[0] && google[0].body.generationConfig.thinkingConfig.thinkingLevel === "low", "an unknown effort falls back to low");

// bad requests
google = [];
r = await call({ [LINK_HEADER]: s1 }, { prompt: "   " });
assert(r.status === 400 && google.length === 0, "an empty prompt is refused");
r = await call({ [LINK_HEADER]: s1 }, { prompt: "x".repeat(200001) });
assert(r.status === 413 && google.length === 0, "a prompt over 200,000 characters is refused");

// Google busy: the same Workers AI backup as Nebulux AI
googleSays = "busy";
google = [];
r = await call({ [LINK_HEADER]: s1 }, { prompt: "hi", maxChars: 500 });
const backup = r.lines.filter((l) => l.d).map((l) => l.d).join("");
const done2 = r.lines.find((l) => l.done);
assert((backup === "backup words" && done2 && done2.model === "workers-ai" && aiCalls === 1) || r.lines.some((l) => l.error), "Google busy: Workers AI answers (and done says so), or a clear error");
googleSays = "ok";

// maintenance lets Orbit's server through on the Pages address, and only this path is added
{
  const mw = readFileSync(new URL("../functions/_middleware.js", import.meta.url), "utf8");
  assert(/\/\^\\\/v1\\\/orbit-ai\$\//.test(mw), "the maintenance page lets /v1/orbit-ai through (Orbit's server only, with the code)");
  const src = readFileSync(new URL("../functions/v1/orbit-ai.js", import.meta.url), "utf8");
  assert(!/console\.log|logError|PUBLISHED_HTML|\.put\(/.test(src), "nothing Orbit sends is logged or saved here");
}

console.log(failed ? `\n${failed} FAILED` : "\nall Orbit link checks passed");
process.exit(failed ? 1 : 0);
