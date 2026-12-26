// AI for visitors of a published website: POST https://nebuluxai.com/v1/site-chat
//   { site, messages: [{ role, content }] }  -> { content }
// Only when the site's owner turned on "AI for visitors" (Website Designer → Dashboard → AI, functions/.../site-ai.js),
// only from the website's own pages, and only while the website is online. It's answered with the owner's own AI key
// when they picked one (Dashboard → AI API, cloudflare-lib/siteaikeys.js), otherwise from their prepaid API balance
// (cloudflare-lib/apirun.js); never one in place of the other. No key is ever in the page, and visitors never see why
// an answer failed: that's in the owner's dashboard. Called by window.NebuluxAI on the site.
import { allow } from "../../cloudflare-lib/ratelimit.js";
import { toPrompt, billedAI } from "../../cloudflare-lib/apirun.js";
import { allowedReturn } from "../../cloudflare-lib/siteauth.js";
import { findByName } from "../../cloudflare-lib/published.js";
import { isBlocked } from "../../cloudflare-lib/reports.js";
import { ownerOffline } from "../../cloudflare-lib/pagesource.js";
import { keyRow, askWithKey, turnsOf } from "../../cloudflare-lib/siteaikeys.js";

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type" };
const out = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json", ...CORS } });
export const onRequestOptions = () => new Response(null, { status: 204, headers: CORS });

const NOT_NOW = "This website's AI isn't available right now.", BUSY = "The AI is busy right now. Try again in a moment.";
// Taken down, unpublished or deleted, or its owner's account is blocked: then its AI doesn't answer either.
async function online(kv, site, owner) {
  if ((await isBlocked(kv, "site", site)) || (await ownerOffline(kv, owner))) return false;
  const rec = (await findByName(null, "site", site)).find((r) => r.created_by_id === owner);
  return !!rec && !rec.hidden;
}

export async function onRequestPost(context) {
  const { request, env } = context;
  const body = await request.json().catch(() => ({}));
  const site = String(body.site || "").toLowerCase();
  if (!/^[a-z0-9-]{1,63}$/.test(site)) return out({ error: "Unknown website." }, 400);
  const kv = env.PUBLISHED_HTML;
  // The owner pays for every answer, so another website can't use this one's AI.
  if (!(await allowedReturn(kv, site, request.headers.get("origin") || ""))) return out({ error: "This website's AI only answers on the website itself." }, 403);
  const cfg = await kv.get(`siteai:${site}`, "json").catch(() => null);
  if (!cfg || !cfg.on || !cfg.owner) return out({ error: "This website's AI isn't turned on." }, 403);
  if (!(await online(kv, site, cfg.owner))) return out({ error: NOT_NOW }, 403);
  const ip = request.headers.get("cf-connecting-ip") || "unknown";
  if (!(await allow(`siteai:${site}:${ip}`, 8, 60))) return out({ error: "You're sending messages very fast. Wait a moment." }, 429);
  if (!(await allow(`siteai:${site}`, 300, 3600))) return out({ error: "This website's AI is very busy. Try again later." }, 429);
  // The site's owner pays for every message, so one visitor (or a bot) can't run their balance down.
  if (!(await allow(`siteai-day:${site}:${ip}`, 60, 86400))) return out({ error: "You've reached today's limit for this website's AI. Come back tomorrow." }, 429);
  const msgs = (Array.isArray(body.messages) ? body.messages : [{ role: "user", content: String(body.message || "") }])
    .filter((m) => m && (m.role === "user" || m.role === "assistant"))
    .slice(-12)
    .map((m) => ({ role: m.role, content: String(m.content || "").slice(0, 4000) }));
  // The owner's own instructions for their assistant, then the visitor's conversation.
  const system = `You are the AI assistant on the website ${site}.nebuluxai.com.${cfg.instructions ? " The website's owner says: " + String(cfg.instructions).slice(0, 2000) : ""} Keep answers short and friendly, and fine for anyone 13 or older. If someone asks, say you're an AI. Never ask for passwords, card numbers or other private details.`;
  if (cfg.keyId) {
    const row = env.DB ? await keyRow(env.DB, site, cfg.owner, cfg.keyId) : null;
    if (!row || !row.model) return out({ error: NOT_NOW }, 503);
    const turns = turnsOf(msgs);
    if (!turns.length) return out({ error: "Write a message first." }, 400);
    const a = await askWithKey(env, row, { system, turns, counted: true });
    if (a.text) return out({ content: a.text });
    if (a.why === "day") return out({ error: "This website's AI has given all its answers for today. Come back tomorrow." }, 429);
    const wait = a.why === "busy" || a.why === "limit";
    return out({ error: wait ? BUSY : NOT_NOW }, wait ? 429 : 503);
  }
  const p = toPrompt([{ role: "system", content: system }, ...msgs]);
  if (p.error) return out({ error: p.error }, 400);
  const r = await billedAI(context, { userId: cfg.owner, model: cfg.model || "nebulux-ai", prompt: p.prompt, question: p.question, effort: "low", note: `Site AI · ${site}` });
  // Visitors never see the owner's billing details.
  if (r.error) return out({ error: r.type === "overloaded" ? BUSY : NOT_NOW }, r.status === 429 ? 429 : 503);
  return out({ content: r.content });
}
