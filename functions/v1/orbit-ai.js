// Nebulux Orbit's AI, through Nebulux AI (owner 2026-12-23: "the orbit ai ... is way dumber than nebulux ai",
// "nobody is going to use orbit if its dumb"). Orbit runs on a Worker of its own with no Gemini key, so its answers
// came from Cloudflare's weaker free backup model. Orbit's server now asks here and gets the same Google Gemini models
// and safety rules as Nebulux AI, on the same free keys, with the same Workers AI backup when Google is busy.
// Only Orbit's server can call this: it sends the private link code both servers read from the shared database
// (cloudflare-lib/servicelink.js). Orbit checks its own usage limits before asking, so nothing is charged here.
//   POST { prompt, maxChars, effort: "low" | "medium" | "high" }   with the header  x-orbit-link: <code>
//   -> one JSON object a line: { d: "text" } pieces, then { done: true, model, tokens, cut_off? } or { error: { type, message } }
import { orbitGenerate } from "../api/apps/6a8b5eb7787b8a4d6a18f662/functions/chatCompletion.js";
import { linkSecret, sameSecret, LINK_HEADER } from "../../cloudflare-lib/servicelink.js";
import { allow } from "../../cloudflare-lib/ratelimit.js";

const fail = (message, status, type = "invalid_request") => new Response(JSON.stringify({ error: { type, message } }), { status, headers: { "content-type": "application/json" } });
export const MAX_PROMPT = 200000;
export const EFFORTS = ["low", "medium", "high"];

export async function onRequestPost(context) {
  const { request, env } = context;
  const sent = request.headers.get(LINK_HEADER) || "";
  const secret = sent && env.DB ? await linkSecret(env.DB).catch(() => null) : null;
  if (!secret || !sameSecret(sent, secret)) return fail("Not allowed.", 401, "authentication");
  // A brake in case something loops: Orbit's own limits (per person) come first.
  if (!(await allow("orbit-link", 240, 60))) return fail("Too many Orbit requests at once. Wait a moment.", 429, "rate_limit");
  const body = await request.json().catch(() => null);
  const prompt = body && typeof body.prompt === "string" ? body.prompt : "";
  if (!prompt.trim()) return fail("Send a prompt.", 400);
  if (prompt.length > MAX_PROMPT) return fail("That request is too long.", 413);
  const maxChars = Math.min(60000, Math.max(200, Number(body.maxChars) || 8000));
  const effort = EFFORTS.includes(body.effort) ? body.effort : "low";
  // Orbit's server doesn't send what it read from someone's connected apps here (it asks Cloudflare's AI itself). If a
  // message with it ever comes through, Cloudflare's AI answers here too, never Google's.
  const cloudflareOnly = body.fromApps === true || /(?:^|\n)(?:Them: )?From (?:your apps|my [A-Z][\w .]{1,24}): /.test(prompt);

  const { readable, writable } = new TransformStream();
  const writer = writable.getWriter(), enc = new TextEncoder();
  const write = (o) => writer.write(enc.encode(JSON.stringify(o) + "\n")).catch(() => {});
  let gone = false;
  request.signal?.addEventListener?.("abort", () => (gone = true));
  context.waitUntil(
    (async () => {
      try {
        const r = await orbitGenerate(env, prompt, maxChars, { effort, cloudflareOnly, onDelta: (t) => write({ d: t }), shouldStop: () => gone });
        await write({ done: true, model: r.model || "", tokens: r.tokens || null, ...(r.cut ? { cut_off: true } : {}), ...(r.stopped ? { stopped: true } : {}) });
      } catch {
        await write({ error: { type: "overloaded", message: "The AI is busy right now." } });
      } finally {
        await writer.close().catch(() => {});
      }
    })()
  );
  return new Response(readable, { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" } });
}
