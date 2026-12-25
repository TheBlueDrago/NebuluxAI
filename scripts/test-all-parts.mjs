// Offline test: every part of a message gets its answer (owner 2026-12-25: "What is 17 x 24? Answer with just the
// number, then in one sentence explain why the sky is blue" came back from Space and Nebula without the number).
// The AI gets a list of what was asked, for every AI at every effort, and a sum it still leaves out is added at the
// end (cloudflare-lib/allparts.js, chatCompletion.js). Google is faked. Run: node scripts/test-all-parts.mjs
import { splitAsks, sumIn, partsNote, missedSum } from "../cloudflare-lib/allparts.js";
const { TERMS_VERSION } = await import(new URL("../cloudflare-lib/terms.js", import.meta.url).href);
const assert = (c, m) => {
  if (!c) {
    console.error("FAIL", m);
    process.exitCode = 1;
  } else console.log("ok", m);
};
const SKY = "What is 17 x 24? Answer with just the number, then in one sentence explain why the sky is blue";

// ---- what a message asks for ----
assert(JSON.stringify(splitAsks(SKY)) === JSON.stringify(["What is 17 x 24? Answer with just the number", "in one sentence explain why the sky is blue"]), `the reported question has two parts (${JSON.stringify(splitAsks(SKY))})`);
for (const [q, n] of [
  ["What's the capital of France? And what is it famous for?", 2],
  ["Name three planets. Then tell me which one is the biggest.", 2],
  ["Who wrote Hamlet, and when was it written?", 2],
  ["What is bread and butter?", 0],
  ["Tell me about dogs and cats", 0],
  ["1. What is a noun?\n2. What is a verb?\n3. Give an example of each.", 3],
  ["Translate \"good morning\" to French; explain how to say it; give me two other greetings", 3],
  ["What is photosynthesis? Keep it short.", 0],
  ["What is 5 + 5? Answer with just the number.", 0],
  ["Why is the sky blue?", 0],
  ["hi", 0],
  ["", 0],
  ["I have a dog. He is brown. What should I name him?", 0],
  ["I'm 12 and I like space. How far is the Moon? How long would it take to drive there?", 2],
  ["Write a poem about rain, then translate it to Spanish", 2],
  ["Explain gravity to me and then give me a quiz question", 2],
  ["```js\nlet a = 1;\n```\nWhat does this do? How can I make it faster?", 0], // with code: left as it is
]) assert(splitAsks(q).length === (n > 1 ? n : 0), `${n > 1 ? n + " parts" : "one question"}: ${JSON.stringify(q.slice(0, 70))} (${splitAsks(q).length})`);
assert(splitAsks("What? ".repeat(400)).length === 0 && splitAsks("What is this? ".repeat(30)).length === 12, "very long messages are left alone, and the list stays short");

// ---- sums ----
for (const [q, want] of [["What is 17 x 24?", "408"], ["what's 1,200 plus 35", "1235"], ["Calculate 7.5 * 4.", "30"], ["how much is 100 divided by 8?", "12.5"], ["What is 9 minus 12?", "-3"], ["What is 6 \u00D7 7, then say hi", "42"], ["solve 81 / 9", "9"]]) assert(sumIn(q)?.is === want, `${q} = ${want}`);
for (const q of ["What is 10 / 3?", "What is 5 / 0?", "What is 2024-12-25?", "What is 3 x 4 x 5?", "What is a 17 x 24 inch frame?", "What is 24 x 36 in cm?", "Is 7 prime?", "What is x + 2?"]) assert(sumIn(q) === null, `not a sum on its own: ${q}`);
assert(missedSum(SKY, "The sky is blue because air scatters blue light.") === "17 x 24 = 408", "the number is missing: it's added");
assert(!missedSum(SKY, "408\n\nThe sky is blue because...") && !missedSum(SKY, "**408** and so on") && !missedSum(SKY, "$17 \\times 24 = 408$. The sky...") && !missedSum("What is 1000 x 3? Then say hi", "3,000. Hi!"), "it's there: nothing is added");
assert(missedSum(SKY, "About 4080 things") !== "" && !missedSum("What is 17 x 24?", "I like it") && !missedSum(SKY, ""), "only the exact number counts, only for a message with more parts, and never for an empty answer");

// ---- what the AI gets, and what comes back ----
let asked = [], reply = "The sky is blue because air scatters blue light the most.";
globalThis.fetch = async (url, init) => {
  const u = String(url);
  if (u.includes("generativelanguage")) {
    asked.push({ model: u.split("/models/")[1].split(":")[0], body: JSON.parse(init.body) });
    const sse = reply.match(/[\s\S]{1,20}/g).map((t) => `data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: t }] } }] })}\n\n`).join("");
    return new Response(`data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: "17 x 24 is 408, so", thought: true }] } }] })}\n\n${sse}`, { status: 200, headers: { "content-type": "text/event-stream" } });
  }
  if (u.endsWith("/entities/User/me")) return new Response(JSON.stringify({ id: "u7", role: "user", is_verified: true }));
  if (u.includes("/entities/")) return new Response("[]");
  return new Response("{}");
};
const cache = new Map();
globalThis.caches = { default: { match: async (r) => (cache.has(r.url) ? new Response(cache.get(r.url)) : undefined), put: async (r, res) => cache.set(r.url, await res.text()), delete: async (r) => cache.delete(r.url) } };
const kv = { get: async (k) => (k.startsWith("terms:") ? { version: TERMS_VERSION } : k === "plan:u7" || k.startsWith("grant:") ? { plan: "pro", expiresAt: null } : null), put: async () => {}, delete: async () => {} };
const { onRequestPost, SAFETY_RULES } = await import(new URL("../functions/api/apps/6a8b5eb7787b8a4d6a18f662/functions/chatCompletion.js", import.meta.url).href);
const ask = async (body) => {
  asked = [];
  cache.clear();
  const wait = [];
  const res = await onRequestPost({ request: new Request("https://x/", { method: "POST", headers: { authorization: "Bearer t", "content-type": "application/json" }, body: JSON.stringify(body) }), env: { PUBLISHED_HTML: kv, GEMINI_API_KEY: "k" }, waitUntil: (p) => wait.push(p) });
  if (!body.stream) return { status: res.status, ...(await res.json()) };
  const lines = (await res.text()).trim().split("\n").map((l) => JSON.parse(l));
  await Promise.all(wait);
  return { status: res.status, ...lines.at(-1), content: lines.map((l) => l.delta || "").join("") };
};
const sent = () => asked[0].body.contents[0].parts.map((p) => p.text || "").join("");
assert(/answer every part of it, in the order it was asked/.test(SAFETY_RULES) && /never your thinking/.test(SAFETY_RULES), "every AI has the rule");
{
  const r = await ask({ prompt: SKY, question: SKY, model: "automatic", effort: "medium" });
  assert(r.status === 200 && /1\. What is 17 x 24\? Answer with just the number \(17 x 24 = 408\)\n2\. in one sentence explain why the sky is blue/.test(sent()), "the AI gets the list of what was asked, with the sum worked out");
  assert(r.content === reply + "\n\n17 x 24 = 408", "and when it still leaves the number out, it's added");
  assert(!/17 x 24 is 408, so/.test(r.content), "the AI's thinking is never shown");
}
const { TIER_OF_MODEL } = await import(new URL("../cloudflare-lib/credits.js", import.meta.url).href);
let everywhere = 0;
for (const model of Object.keys(TIER_OF_MODEL)) for (const effort of ["low", "medium", "high", "extra", "ultracode"]) {
  const r = await ask({ prompt: SKY, question: SKY, model, effort, stream: true });
  if (r.status === 200 && r.done && /asks for 2 things/.test(sent()) && r.content.endsWith("17 x 24 = 408")) everywhere++;
  else if (r.status !== 200) console.log("  ", model, effort, r.status, r.error);
}
assert(everywhere === Object.keys(TIER_OF_MODEL).length * 5 && everywhere >= 20, `the same for every AI at every effort, while it's being written (${everywhere})`);
{
  reply = "408\n\nThe sky is blue because air scatters blue light the most.";
  const r = await ask({ prompt: SKY, question: SKY, model: "claude_opus_4_8", effort: "high", stream: true });
  assert(r.content === reply, "a complete answer stays exactly as the AI wrote it");
  await ask({ prompt: "Why is the sky blue?", question: "Why is the sky blue?", model: "claude-sonnet-5", effort: "high" });
  assert(sent() === "Why is the sky blue?", "one question goes to the AI as it is");
  const q = "Change the title. Then add a map";
  await ask({ prompt: `You are Nebulux AI Website Designer. ... Latest request: ${q}`, question: q, model: "automatic" });
  assert(!/Reminder for this answer/.test(sent()), "changes in the designers don't get the list: their reply is code");
}
