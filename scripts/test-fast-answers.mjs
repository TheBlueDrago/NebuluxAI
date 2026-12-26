// Offline test: nobody waits a minute for a short answer (2026-12-25: 27 to 68 seconds at low effort). When a free
// model is stuck or refuses, the next one and the backup AI are asked beside it (chatCompletion.js PATIENCE and
// runWithBackup). A stand-in for Google acts out each case; they run at the same time. Run: node scripts/test-fast-answers.mjs
const { TERMS_VERSION } = await import(new URL("../cloudflare-lib/terms.js", import.meta.url).href);
const { onRequestPost, orbitGenerate, patienceFor, PATIENCE } = await import(new URL("../functions/api/apps/6a8b5eb7787b8a4d6a18f662/functions/chatCompletion.js", import.meta.url).href);
const assert = (c, m) => {
  if (!c) {
    console.error("FAIL", m);
    process.exitCode = 1;
  } else console.log("ok", m);
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const enc = new TextEncoder();
const sse = (parts, more = {}) => enc.encode("data: " + JSON.stringify({ candidates: [{ content: { parts }, ...more }] }) + "\n\n");

// What the two models do in each case, by the words of the question: big = gemini-3.8-flash (asked first), small = 3.6.
const HANG = { hang: true }, says = (text, at = 0) => ({ text, at }), NO = { status: 429 };
const CASES = {
  "stuck first": { big: HANG, small: says("small one") },
  "slow first": { big: says("big one", 5500), small: HANG },
  "both stuck": { big: HANG, small: HANG },
  "both refuse": { big: NO, small: NO },
  "thinks a while": { big: { text: "thought it through", thinks: 6000 }, small: says("small one") },
  "both write": { big: { words: ["b1 ", "b2 ", "b3"], at: 4300 }, small: { words: ["s1 ", "s2 ", "s3"], at: 400 } },
  "pressed stop": { big: HANG, small: HANG },
  "one try only": { big: HANG, small: says("small one") },
  "not allowed": { big: { blocked: true }, small: says("small one") },
  "no thoughts": { big: { refuses: /includeThoughts/, text: "fine without" }, small: HANG },
  "no budgets": { big: { refuses: /thinkingBudget/, text: "high it is" }, small: HANG },
};
const calls = []; // { name, model, settings, hungUp }
globalThis.fetch = async (url, init = {}) => {
  const u = String(url);
  if (u.endsWith("/entities/User/me")) return new Response(JSON.stringify({ id: "u1", role: "user" }));
  if (!u.includes("generativelanguage")) return new Response("[]");
  const body = JSON.parse(init.body), asked = body.contents[0].parts[0].text;
  const name = Object.keys(CASES).find((n) => asked.includes(n));
  const which = u.includes("gemini-3.8-flash") ? "big" : "small", todo = CASES[name][which];
  const call = { name, model: which, settings: JSON.stringify(body.generationConfig.thinkingConfig || null), hungUp: false };
  calls.push(call);
  const gone = new Promise((_, no) => init.signal.addEventListener("abort", () => {
    call.hungUp = true;
    no(new DOMException("Aborted", "AbortError"));
  }));
  gone.catch(() => {});
  if (todo.hang) return gone;
  if (todo.status) return new Response('{"error":{"code":429}}', { status: todo.status });
  if (todo.refuses?.test(call.settings)) return new Response('{"error":{"code":400,"message":"Thinking setting is not supported"}}', { status: 400 });
  if (todo.at) await Promise.race([wait(todo.at), gone]);
  return new Response(
    new ReadableStream({
      async start(c) {
        try {
          if (todo.blocked) c.enqueue(sse([], { finishReason: "SAFETY" }));
          for (let t = 0; t < (todo.thinks || 0); t += 1000) {
            c.enqueue(sse([{ text: "secret thought", thought: true }]));
            await Promise.race([wait(1000), gone]);
          }
          for (const w of todo.words || (todo.text ? [todo.text] : [])) {
            c.enqueue(sse([{ text: w }]));
            await Promise.race([wait(todo.words ? 300 : 0), gone]);
          }
          c.close();
        } catch (e) {
          c.error(e);
        }
      },
    }),
    { status: 200 }
  );
};
const AI = { run: async () => new ReadableStream({ start(c) { c.enqueue(enc.encode('data: {"response":"backup words"}\n\ndata: [DONE]\n\n')); c.close(); } }) };
const ask = async (name, opts = {}, env = {}) => {
  const t0 = Date.now(), pieces = [];
  let r, err;
  try {
    r = await orbitGenerate({ GEMINI_API_KEY: "k", AI, ...env }, name, 8000, { effort: "low", onDelta: (t) => pieces.push(t), ...opts });
  } catch (e) {
    err = e;
  }
  return { ...(r || {}), err, pieces: pieces.join(""), s: (Date.now() - t0) / 1000, calls: calls.filter((c) => c.name === name) };
};
// One try, as Nebulux Orbit's API asks (it has its own backup): through the real function, billed to the API.
const oneTry = async () => {
  const kv = { get: async (k) => (k.startsWith("terms:") ? { version: TERMS_VERSION } : null), put: async () => {}, delete: async () => {} };
  const t0 = Date.now();
  const r = await onRequestPost({
    request: new Request("https://x/", { method: "POST", headers: { authorization: "Bearer t", "content-type": "application/json", "x-nx-api-billing": "site" }, body: JSON.stringify({ prompt: "one try only", model: "claude-sonnet-5", fast: true, effort: "low", apiMaxChars: 500 }) }),
    env: { PUBLISHED_HTML: kv, GEMINI_API_KEY: "k", SITE_AUTH_KEY: "site", AI },
    waitUntil: () => {},
  });
  return { status: r.status, ...(await r.json()), s: (Date.now() - t0) / 1000, calls: calls.filter((c) => c.name === "one try only") };
};
let stop = false;
setTimeout(() => (stop = true), 1000);
const [stuck, slow, both, refuse, thinks, race, stopped, single, blocked, plain, budget] = await Promise.all([
  ask("stuck first"), ask("slow first"), ask("both stuck"), ask("both refuse"), ask("thinks a while"), ask("both write"),
  ask("pressed stop", { shouldStop: () => stop }), oneTry(), ask("not allowed"), ask("no thoughts"), ask("no budgets", { effort: "ultracode" }),
]);

assert(stuck.text === "small one" && stuck.s < 6 && stuck.calls[0].hungUp, `the first AI is stuck: the next one answers in ${stuck.s.toFixed(1)} s, and the stuck one is hung up on`);
assert(slow.text === "big one" && slow.s < 7 && slow.calls.filter((c) => c.model === "big").length === 1, `asking the next one doesn't cancel the first: it still answers when it's the first to write (${slow.s.toFixed(1)} s)`);
assert(both.text === "backup words" && both.model === "workers-ai" && both.s < 10 && both.calls.every((c) => c.hungUp), `both are stuck: the backup AI answers in ${both.s.toFixed(1)} s`);
assert(refuse.text === "backup words" && refuse.s < 10 && refuse.calls.length >= 4, `both refuse: they're asked again, and the backup AI answers in ${refuse.s.toFixed(1)} s`);
assert(thinks.text === "thought it through" && thinks.calls.length === 1, "an AI that's thinking isn't taken for a stuck one: no other is asked");
assert(!/secret/.test(thinks.text + thinks.pieces) && /includeThoughts/.test(thinks.calls[0].settings) && /"low"/.test(thinks.calls[0].settings), "its thoughts are only a sign that it's working: they're never shown");
assert(race.text === "b1 b2 b3" || race.text === "s1 s2 s3" ? race.pieces === race.text : false, `two that write at the same time: people read only one of them ("${race.pieces}")`);
assert(stopped.stopped && !stopped.text && stopped.s < 2 && stopped.calls.every((c) => c.hungUp), "Stop while waiting: it ends right away and nobody goes on writing");
assert(single.status === 503 && single.busy === true && single.calls.length === 1 && single.s > 5 && single.s < 9, `Orbit's one try stays one try (${single.calls.length} call, ${single.s.toFixed(1)} s)`);
assert(blocked.err && /blocked: SAFETY/.test(blocked.err.message) && blocked.calls.length === 1, "an answer held back for safety isn't asked of another AI");
assert(plain.text === "fine without" && plain.calls.length === 2 && !/includeThoughts/.test(plain.calls[1].settings) && /"low"/.test(plain.calls[1].settings), "a model that won't show its thoughts is asked without them, at the same effort");
assert(budget.text === "high it is" && /"thinkingLevel":"high"/.test(budget.calls.at(-1).settings), "UltraCode on a model that won't take a thinking budget thinks at its highest level, not at the normal one");

// Harder work gets more time, and so do the designers, whose pages the backup AI can't write as long.
const order = ["low", "medium", "high", "extra", "ultracode"].map((e) => PATIENCE[e]);
assert(order.every((p, i) => p.next < p.backup && p.next < p.think && (!i || (p.next >= order[i - 1].next && p.backup >= order[i - 1].backup && p.think >= order[i - 1].think))), "more effort, more time to begin and to think");
assert(patienceFor("low", true).backup >= 40000 && patienceFor("low", false) === PATIENCE.low && patienceFor("ultracode", true).think === PATIENCE.ultracode.think, "websites and games wait longer for the main AIs");
