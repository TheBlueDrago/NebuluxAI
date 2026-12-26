// A website owner's own keys for AI companies (Website Designer → Dashboard → AI API, functions/site-ai-keys.js), each
// with a name they choose. The website's AI (window.NebuluxAI on the page, functions/v1/site-chat.js) can answer
// visitors with one of them instead of the owner's Nebulux API balance. The AI company then bills the owner itself.
//
// How a key is kept: sealed (AES-GCM, seal.js) in the D1 table site_ai_keys, tied to its website, its own id and its
// owner, so a sealed key copied onto another row doesn't open. It's opened only on the server, only for a request to
// the company it belongs to. It never goes to a browser again, not even its owner's: lists have its name, company,
// model and last four characters. It's never in a page either: a page only knows NebuluxAI.chat().
import { COMPANIES, isCompany, MAX_KEYS, MAX_NAME, DAILY_CHOICES, DAILY_DEFAULT, companyOfKey, cleanKey, lastFour } from "./aiCompanies.js";
import { seal, unseal } from "./seal.js";
import { secretKeyIn } from "../src/lib/privateInfo.js";

// Where each company's API is. All but Anthropic's work the way OpenAI's does (chat/completions).
const BASE = {
  openai: "https://api.openai.com/v1",
  anthropic: "https://api.anthropic.com/v1",
  gemini: "https://generativelanguage.googleapis.com/v1beta/openai",
  groq: "https://api.groq.com/openai/v1",
  openrouter: "https://openrouter.ai/api/v1",
  mistral: "https://api.mistral.ai/v1",
  deepseek: "https://api.deepseek.com/v1",
  xai: "https://api.x.ai/v1",
  together: "https://api.together.xyz/v1",
  perplexity: "https://api.perplexity.ai",
  cohere: "https://api.cohere.ai/compatibility/v1",
};
const ANSWER_TOKENS = 4000; // the most one answer may use, thinking included
const ANSWER_MS = 60000, CHECK_MS = 20000;
const MAX_READ = 2 * 1024 * 1024;

// ---- the address of "Another company": https on the public internet only ----
const BAD_HOST = /^(localhost|.*\.local|.*\.internal|.*\.localhost|(.*\.)?nebuluxai\.com|(.*\.)?pages\.dev|(.*\.)?workers\.dev|metadata\.google\.internal)$/i;
const IP = /^\[?[0-9a-f:.]+\]?$/i;
// -> { base } or { error }, or { company } when the address is one of the companies above
export function cleanBase(raw) {
  const help = "Type the web address of the company's API, like https://api.example.com/v1.";
  let u;
  try {
    u = new URL(String(raw || "").trim());
  } catch {
    return { error: help };
  }
  if (u.protocol !== "https:" || u.username || u.password || u.port || !u.hostname.includes(".") || IP.test(u.hostname) || BAD_HOST.test(u.hostname)) return { error: "Only https addresses on the public internet work here. " + help };
  const known = Object.keys(BASE).find((id) => new URL(BASE[id]).hostname === u.hostname.toLowerCase());
  if (known) return { company: known };
  // People paste the whole address of the chat call: only its start is needed.
  const path = u.pathname.replace(/\/+$/, "").replace(/\/(?:chat\/completions|completions|models)$/i, "").replace(/\/+$/, "");
  if ((u.origin + path).length > 300) return { error: help };
  return { base: u.origin + path };
}

// ---- talking to a company ----
async function readSome(res) {
  if (!res.body) return "";
  const reader = res.body.getReader(), dec = new TextDecoder();
  let text = "", size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + dec.decode();
    size += value.length;
    if (size > MAX_READ) {
      reader.cancel().catch(() => {});
      return "";
    }
    text += dec.decode(value, { stream: true });
  }
}
// -> { status, data }; status 0 when there was no answer. Never follows a redirect: the key would go along.
async function call(url, { key, company, body, ms = CHECK_MS }) {
  const headers = company === "anthropic" ? { "x-api-key": key, "anthropic-version": "2023-06-01" } : { authorization: `Bearer ${key}` };
  if (body) headers["content-type"] = "application/json";
  try {
    const res = await fetch(url, { method: body ? "POST" : "GET", headers, body: body ? JSON.stringify(body) : undefined, redirect: "manual", signal: AbortSignal.timeout(ms) });
    let data = null;
    try {
      data = JSON.parse(await readSome(res));
    } catch {
      data = null;
    }
    return { status: res.status, data };
  } catch {
    return { status: 0, data: null };
  }
}

// Why a company said no, as one of the words problemText explains. Its own text is only looked at here and never
// passed on or saved: some repeat part of the key in it.
export function whyNot({ status, data }) {
  const t = JSON.stringify(data || "").slice(0, 5000).toLowerCase();
  if (!status) return "down";
  // Before 401: Perplexity answers 401 for an account without credit too.
  if (status === 402 || /insufficient[_ ](?:quota|balance|funds|credits)|credit balance|no credits|any credits|out of credits?|more credits|available credits|spending limit|payment required/.test(t)) return "credit";
  if (status === 401) return "key";
  if (/api[ _]?key/.test(t) && status === 400) return "key";
  if (status === 404 || (/model/.test(t) && /not[ _](?:exist|found|support|allowed|available)|does ?n.t (?:exist|support)|invalid[ _]model|unknown model|no such model|have access|decommissioned|deprecated/.test(t))) return "model";
  if (status === 403) return "key";
  if (status === 429) return "limit";
  if (status === 529 || status === 503) return "busy";
  if (status >= 500 || (status >= 300 && status < 400)) return "down";
  return "refused";
}
export function problemText(why, company, model) {
  const c = company === "other" || !isCompany(company) ? "The company" : COMPANIES[company].name;
  return {
    key: `${c} says this key is wrong or was turned off. Make a new one there, then press New key.`,
    credit: `${c} says your account there has no credit left, or it reached its spending limit. Add credit there, then try again.`,
    model: `${c} doesn't let this key use ${model ? `"${model}"` : "that model"}. Pick another model.`,
    limit: `${c} says this key reached a limit: too many questions at once, or no credit left there. Wait a little, or check your credit there.`,
    busy: `${c} is very busy right now. Try again in a moment.`,
    down: `${c} isn't answering right now. Try again in a moment.`,
    empty: `${c} sent no answer. A smaller model may work better.`,
    refused: `${c} didn't accept the question. Another model may work.`,
    open: "This key can't be opened any more. Press New key and paste it again.",
  }[why] || `${c} didn't answer.`;
}

// ---- which models a key can use ----
// Lists have much more than chat models in them (pictures, voice, search…).
const NOT_CHAT = /embed|moderation|whisper|tts|audio|realtime|transcri|image|imagine|dall-?e|sora|veo|imagen|video|rerank|guard|ocr|aqa|robotics|computer-use|\blive\b|babbage|davinci|codex|deep-research|orpheus|playai|voxtral/i;
const ONLY = { openai: /^(?:gpt-|chatgpt-|o\d)/, gemini: /^(?:gemini|gemma)/ };
const SKIP = { openai: /-pro(?:-|$)|search|instruct|-\d{4}-\d{2}-\d{2}$|-\d{4}$/ };
const newest = (a, b) => (b.at || 0) - (a.at || 0) || b.id.localeCompare(a.id, "en", { numeric: true });
export function chatModels(company, data) {
  const list = Array.isArray(data) ? data : (data && (data.data || data.models)) || [];
  const out = new Map();
  for (const m of Array.isArray(list) ? list : []) {
    const id = String((m && (m.id || m.name)) || "").replace(/^models\//, "");
    if (!id || id.length > 120 || NOT_CHAT.test(id)) continue;
    if (ONLY[company] && !ONLY[company].test(id)) continue;
    if (SKIP[company] && SKIP[company].test(id)) continue;
    if (m.type && company === "together" && m.type !== "chat") continue; // others use "type" for something else
    if (m.capabilities && m.capabilities.completion_chat === false) continue;
    const label = String(m.display_name || "").trim().slice(0, 80);
    out.set(id, { id, name: label || id, at: typeof m.created === "number" ? m.created : 0 });
  }
  const models = [...out.values()];
  if (company !== "anthropic") models.sort(newest); // Anthropic's come newest first already
  if (company === "gemini") models.sort((a, b) => /^gemini/.test(b.id) - /^gemini/.test(a.id));
  return models.slice(0, 300).map(({ id, name }) => ({ id, name }));
}

// Is this key good, and which models can it use? Free: no question is asked.
// -> { ok, models: [{ id, name }] } (none when the company doesn't list them), or { why }
export async function checkKey({ company, base, key }) {
  const at = company === "other" ? base : BASE[company];
  if (company === "openrouter") {
    // Its list has hundreds of models and is the same for everyone, so only the key is checked.
    const r = await call(`${at}/key`, { key, company });
    return r.status === 200 ? { ok: true, models: [] } : { why: whyNot(r) };
  }
  if (company === "perplexity") {
    // It has no list. A question for a model that isn't there is refused without costing anything, after the key
    // was looked at.
    const r = await call(`${at}/chat/completions`, { key, company, body: { model: "nebulux-key-check", messages: [{ role: "user", content: "Hello" }] } });
    const why = r.status === 200 ? "" : whyNot(r);
    return !why || why === "model" || why === "refused" ? { ok: true, models: [] } : { why };
  }
  const r = await call(company === "cohere" ? "https://api.cohere.com/v1/models?endpoint=chat&page_size=100" : `${at}/models${company === "anthropic" ? "?limit=100" : ""}`, { key, company });
  if (r.status === 200) return { ok: true, models: chatModels(company, r.data) };
  const why = whyNot(r);
  // Another company's service may have no list at all: then the key is tried with the first question.
  if (company === "other" && r.status && !["key", "credit", "limit"].includes(why)) return { ok: true, models: [] };
  return { why: why === "model" ? "down" : why };
}

// ---- asking a question ----
// The conversation the way every company takes it: starts with the visitor, takes turns, ends with the visitor. The
// owner pays for what the AI reads too, so only the latest messages that fit in ASK_CHARS go along.
const ASK_CHARS = 12000;
export function turnsOf(messages) {
  const recent = [];
  let size = 0;
  for (const m of [...messages].reverse()) {
    const content = String(m.content || "").trim();
    if (!content) continue;
    size += content.length;
    if (recent.length && size > ASK_CHARS) break;
    recent.unshift({ role: m.role, content });
  }
  const out = [];
  for (const { role, content } of recent) {
    if (!out.length && role !== "user") continue;
    const last = out[out.length - 1];
    if (last && last.role === role) last.content += "\n\n" + content;
    else out.push({ role, content });
  }
  return out.length && out[out.length - 1].role === "user" ? out : [];
}
const textOf = (c) => (typeof c === "string" ? c : Array.isArray(c) ? c.filter((p) => p && p.type === "text").map((p) => p.text || "").join("") : "");
const CANT = "Sorry, I can't help with that one.";

// -> { text } or { why }
export async function askCompany({ company, base, key, model, system, turns }) {
  const at = company === "other" ? base : BASE[company];
  if (company === "anthropic") {
    const body = { model, max_tokens: ANSWER_TOKENS, system, messages: turns };
    // Short answers for visitors: the newer Claude models think less, and cost less, on low. Older ones don't know the setting.
    const low = /^claude-(?:fable|mythos|opus|sonnet|haiku)-(?:[5-9]|\d{2})(?:-|$)|^claude-opus-4-[5-8]|^claude-sonnet-4-6/.test(model);
    let r = await call(`${at}/messages`, { key, company, body: low ? { ...body, output_config: { effort: "low" } } : body, ms: ANSWER_MS });
    if (low && r.status === 400 && /effort|output_config/i.test(JSON.stringify(r.data || ""))) r = await call(`${at}/messages`, { key, company, body, ms: ANSWER_MS });
    if (r.status !== 200 || !r.data) return { why: whyNot(r) };
    const text = textOf(r.data.content).trim();
    if (text) return { text };
    return r.data.stop_reason === "refusal" ? { text: CANT } : { why: "empty" };
  }
  const messages = [{ role: "system", content: system }, ...turns];
  const limits = company === "openai" ? ["max_completion_tokens"] : company === "other" ? ["max_tokens", "max_completion_tokens"] : ["max_tokens"];
  let r = null;
  for (const name of limits) {
    r = await call(`${at}/chat/completions`, { key, company, body: { model, messages, [name]: ANSWER_TOKENS }, ms: ANSWER_MS });
    if (r.status !== 400 || !/max_(?:completion_)?tokens/.test(JSON.stringify(r.data || ""))) break;
  }
  const choice = r.data && Array.isArray(r.data.choices) ? r.data.choices[0] : null;
  if (r.status !== 200 || !choice) return { why: r.status === 200 ? (r.data && r.data.error ? whyNot({ status: 400, data: r.data }) : "empty") : whyNot(r) };
  const msg = choice.message || {};
  // Some models write their thinking into the answer first.
  const text = textOf(msg.content).replace(/^\s*<think(?:ing)?>[\s\S]*?(?:<\/think(?:ing)?>|$)/i, "").trim();
  if (text) return { text };
  if (msg.refusal || choice.finish_reason === "content_filter") return { text: CANT };
  return { why: "empty" };
}

// ---- the table ----
let ready = false;
async function ensure(db) {
  if (ready) return;
  await db.prepare("CREATE TABLE IF NOT EXISTS site_ai_keys (id TEXT PRIMARY KEY, site TEXT NOT NULL, user_id TEXT NOT NULL, name TEXT NOT NULL, company TEXT NOT NULL, base TEXT, model TEXT, sealed TEXT NOT NULL, last4 TEXT, daily INTEGER, day TEXT, n INTEGER DEFAULT 0, added TEXT, used TEXT, problem TEXT)").run();
  await db.prepare("CREATE INDEX IF NOT EXISTS site_ai_keys_site ON site_ai_keys (site, user_id)").run();
  ready = true;
}
const today = (now = new Date()) => now.toISOString().slice(0, 10); // the count starts again at midnight UTC
const bindOf = (row) => `siteai|${row.site}|${row.id}|${row.user_id}`;

// What the owner's dashboard gets. Never the key, sealed or not.
export const shownKey = (r, now) => ({
  id: r.id, name: r.name, company: r.company, base: r.base || undefined, model: r.model || "", lastFour: r.last4 || "",
  daily: r.daily || DAILY_DEFAULT, today: r.day === today(now) ? r.n || 0 : 0, added: r.added, used: r.used || null,
  problem: r.problem ? problemText(r.problem, r.company, r.model) : "",
});
export async function keysOf(db, site, owner) {
  await ensure(db);
  return (await db.prepare("SELECT * FROM site_ai_keys WHERE site = ? AND user_id = ? ORDER BY added, id").bind(site, owner).all()).results || [];
}
export async function keyRow(db, site, owner, id) {
  await ensure(db);
  return (await db.prepare("SELECT * FROM site_ai_keys WHERE id = ? AND site = ? AND user_id = ?").bind(String(id || ""), site, owner).first()) || null;
}
export const openKey = (env, row) => unseal(env, row.sealed, bindOf(row));

// A name for people to tell keys apart by. Pasting the key itself here by mistake would show it in the dashboard.
export function nameError(name, others, key) {
  if (name.length > MAX_NAME) return `Names can be up to ${MAX_NAME} characters.`;
  if (secretKeyIn(name) || companyOfKey(name) || (key && (name.includes(key) || (name.length >= 12 && key.includes(name))))) return "That looks like the key itself. Give it a name you'll know it by, like Shop chat.";
  if (others.some((o) => o.name.toLowerCase() === name.toLowerCase())) return "You already have a key with that name. Give this one another name.";
  return "";
}
export const cleanName = (raw) => String(raw || "").replace(/[\x00-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, "").replace(/\s+/g, " ").trim();
// "OpenAI key", then "OpenAI key 2"
export function freeName(company, others) {
  const first = `${company === "other" ? "AI" : COMPANIES[company].name} key`;
  for (let i = 1; ; i++) {
    const name = i === 1 ? first : `${first} ${i}`;
    if (!others.some((o) => o.name.toLowerCase() === name.toLowerCase())) return name;
  }
}

// Checks a pasted key and who it's for, before it's sent anywhere. -> { key, company, base } or { error, company? }
export function readKey({ key: raw, company, url }) {
  const key = cleanKey(raw);
  if (!key) return { error: String(raw || "").trim() ? "That doesn't look like an API key. Copy the whole key, without spaces." : "Paste your API key." };
  if (!isCompany(company)) return { error: "Pick the AI company the key is from." };
  let base = "";
  if (company === "other") {
    const b = cleanBase(url);
    if (b.error) return { error: b.error };
    if (b.company) return { error: `That's ${COMPANIES[b.company].name}'s address. Pick ${COMPANIES[b.company].name} as the AI company.`, company: b.company };
    base = b.base;
  }
  // A key only ever goes to the company it's from: never to another one, or to an address someone gave them.
  const from = companyOfKey(key);
  if (from && from !== company) return { error: `That key is from ${COMPANIES[from].name}. Pick ${COMPANIES[from].name} as the AI company.`, company: from };
  return { key, company, base };
}

export async function addKey(env, { site, owner, name, key, company, base }) {
  await ensure(env.DB);
  const row = { id: crypto.randomUUID().replace(/-/g, "").slice(0, 16), site, user_id: owner };
  const sealed = await seal(env, key, bindOf(row));
  await env.DB.prepare("INSERT INTO site_ai_keys (id, site, user_id, name, company, base, model, sealed, last4, daily, added) VALUES (?, ?, ?, ?, ?, ?, '', ?, ?, ?, ?)")
    .bind(row.id, site, owner, name, company, base || null, sealed, lastFour(key), DAILY_DEFAULT, new Date().toISOString()).run();
  return row.id;
}
export async function replaceKey(env, row, key) {
  const sealed = await seal(env, key, bindOf(row));
  await env.DB.prepare("UPDATE site_ai_keys SET sealed = ?, last4 = ?, problem = NULL WHERE id = ?").bind(sealed, lastFour(key), row.id).run();
}
const FIELDS = { name: (v) => v, model: (v) => v, daily: (v) => (DAILY_CHOICES.includes(Number(v)) ? Number(v) : DAILY_DEFAULT) };
export async function setField(db, row, field, value) {
  if (!FIELDS[field]) return;
  // Another model may not have the last one's problem.
  await db.prepare(`UPDATE site_ai_keys SET ${field} = ?${field === "model" ? ", problem = NULL" : ""} WHERE id = ?`).bind(FIELDS[field](value), row.id).run();
}
export async function deleteKey(db, row) {
  await db.prepare("DELETE FROM site_ai_keys WHERE id = ?").bind(row.id).run();
}
export const tooMany = (rows) => rows.length >= MAX_KEYS;
export const cleanModel = (raw) => {
  const m = String(raw || "").trim().replace(/^models\//, "");
  return /^[\w.:@/+-]{1,120}$/.test(m) && !companyOfKey(m) ? m : "";
};

// The website was deleted (pagecleanup.js): its keys go too.
export async function forgetSiteKeys(db, site) {
  await ensure(db);
  await db.prepare("DELETE FROM site_ai_keys WHERE site = ?").bind(site).run();
}

// One question answered with this key. counted: it's a visitor's, so it uses up one of the day's answers.
// -> { text } or { why } ("day": today's answers are used up). What went wrong is kept on the key, so its owner sees
// it in the dashboard, and cleared by the next answer that works. The question and the answer aren't kept.
export async function askWithKey(env, row, { system, turns, counted = false, now = new Date() }) {
  const db = env.DB, day = today(now);
  await ensure(db);
  const note = (why) => ((row.problem || null) === (why || null) ? null : db.prepare("UPDATE site_ai_keys SET problem = ? WHERE id = ?").bind(why || null, row.id).run().catch(() => null));
  const key = await openKey(env, row);
  if (!key) {
    await note("open");
    return { why: "open" };
  }
  if (counted) {
    // One statement, so visitors asking at the same moment can't go over the limit together.
    const r = await db.prepare("UPDATE site_ai_keys SET n = CASE WHEN day = ?1 THEN n + 1 ELSE 1 END, day = ?1, used = ?2 WHERE id = ?3 AND (day IS NULL OR day <> ?1 OR n < ?4)")
      .bind(day, now.toISOString(), row.id, row.daily || DAILY_DEFAULT).run();
    if (!(r.meta && r.meta.changes)) return { why: "day" };
  }
  const a = await askCompany({ company: row.company, base: row.base, key, model: row.model, system, turns });
  if (a.why && counted) await db.prepare("UPDATE site_ai_keys SET n = n - 1 WHERE id = ? AND day = ? AND n > 0").bind(row.id, day).run().catch(() => null);
  // A busy moment isn't something the owner can fix, so it isn't kept as a problem.
  if (!(a.why === "busy" || a.why === "down")) await note(a.why);
  // Never the key, whatever the company wrote back.
  return a.text ? { text: a.text.split(key).join("[key]").slice(0, 20000) } : a;
}
