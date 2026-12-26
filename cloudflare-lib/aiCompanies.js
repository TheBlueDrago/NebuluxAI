// The AI companies whose keys a website's owner can add (Website Designer → Dashboard → AI API), and what a key says
// about itself. Shared by the page (src/components/designer/SiteAIKeys.jsx) and the server (siteaikeys.js, which also
// knows how to talk to each company). No secrets here.
//   name     what people see
//   makes    the AI people know it by, when that's a different name
//   keyPage  where its keys are made
//   models   for companies that don't list their models to a key: names to suggest (any name can be typed)
export const COMPANIES = {
  openai: { name: "OpenAI", makes: "ChatGPT", keyPage: "https://platform.openai.com/api-keys" },
  anthropic: { name: "Anthropic", makes: "Claude", keyPage: "https://platform.claude.com/settings/keys" },
  gemini: { name: "Google", makes: "Gemini", keyPage: "https://aistudio.google.com/apikey" },
  groq: { name: "Groq", keyPage: "https://console.groq.com/keys" },
  openrouter: { name: "OpenRouter", makes: "many AIs with one key", keyPage: "https://openrouter.ai/settings/keys", models: ["openrouter/auto"], modelPage: "https://openrouter.ai/models" },
  mistral: { name: "Mistral", keyPage: "https://console.mistral.ai/api-keys" },
  deepseek: { name: "DeepSeek", keyPage: "https://platform.deepseek.com/api_keys" },
  xai: { name: "xAI", makes: "Grok", keyPage: "https://console.x.ai" },
  together: { name: "Together AI", keyPage: "https://api.together.ai/settings/api-keys" },
  perplexity: { name: "Perplexity", keyPage: "https://www.perplexity.ai/settings/api", models: ["sonar", "sonar-pro"], modelPage: "https://docs.perplexity.ai" },
  cohere: { name: "Cohere", keyPage: "https://dashboard.cohere.com/api-keys" },
  other: { name: "Another company", other: true },
};
export const COMPANY_IDS = Object.keys(COMPANIES);
export const isCompany = (id) => Object.prototype.hasOwnProperty.call(COMPANIES, id);
// "OpenAI (ChatGPT)"
export const companyLabel = (id) => (isCompany(id) ? COMPANIES[id].name + (COMPANIES[id].makes ? ` (${COMPANIES[id].makes})` : "") : "");

export const MAX_KEYS = 10; // for each website
export const MAX_NAME = 40;
export const DAILY_CHOICES = [50, 100, 200, 500, 1000, 5000]; // answers a day one key may give
export const DAILY_DEFAULT = 200;

// Many keys say whose they are in how they start. A plain "sk-" doesn't: OpenAI's older keys, DeepSeek's and other
// services' all start that way.
const STARTS = [
  ["anthropic", /^sk-ant-/],
  ["openrouter", /^sk-or-/],
  ["openai", /^sk-(?:proj|svcacct|admin)-/],
  ["groq", /^gsk_/],
  ["xai", /^xai-/],
  ["perplexity", /^pplx-/],
  ["gemini", /^AIza[\w-]{30,}$/],
];
export const companyOfKey = (key) => (STARTS.find(([, re]) => re.test(String(key || ""))) || [""])[0];

// What people really paste: with spaces or quotes around it, as "Bearer …", or a whole OPENAI_API_KEY="…" line.
// -> the key, or "" when it can't be one (keys are plain letters, digits and signs, with no spaces).
export function cleanKey(raw) {
  let k = String(raw || "").trim();
  k = k.replace(/^(?:export\s+)?[A-Z][A-Z0-9_]*\s*=\s*/, "").replace(/;$/, "").trim();
  k = k.replace(/^["'`]+|["'`]+$/g, "").replace(/^Bearer\s+/i, "").trim();
  return /^[\x21-\x7e]{8,1000}$/.test(k) ? k : "";
}

// Its last four characters, so its owner can tell two keys apart. Not for very short keys, where four would give
// too much of it away.
export const lastFour = (key) => (String(key).length >= 20 ? String(key).slice(-4) : "");

// Does this website have AI in it? Then its dashboard gets the AI API section: the built-in AI (NebuluxAI), or a call
// to an AI company.
const AI_HOSTS = /\b(?:api\.openai\.com|api\.anthropic\.com|generativelanguage\.googleapis\.com|api\.groq\.com|openrouter\.ai\/api|api\.mistral\.ai|api\.deepseek\.com|api\.x\.ai|api\.together\.(?:xyz|ai)|api\.perplexity\.ai|api\.cohere\.(?:ai|com)|api-inference\.huggingface\.co)\b/i;
export const pageHasAI = (html) => /\bNebuluxAI\b/.test(String(html || "")) || AI_HOSTS.test(String(html || ""));

// A real AI key left in a page's code: anyone who opens the page can copy it and spend its owner's money, so such a
// page isn't published (published.js). -> the company it belongs to, or "". Stricter than secretKeyIn in
// src/lib/privateInfo.js, which only warns: placeholders like sk-your-key-here, and class names, don't count.
const IN_PAGE = [
  ["Anthropic", /\bsk-ant-[\w-]{40,}/g],
  ["OpenRouter", /\bsk-or-(?:v\d-)?[A-Za-z0-9]{40,}/g],
  ["OpenAI", /\bsk-(?:proj|svcacct|admin)-[\w-]{40,}/g],
  ["Groq", /\bgsk_[A-Za-z0-9]{40,}/g],
  ["xAI", /\bxai-[A-Za-z0-9]{40,}/g],
  ["Perplexity", /\bpplx-[A-Za-z0-9]{40,}/g],
  ["an AI company", /\bsk-(?:[A-Za-z0-9]{40,}|[0-9a-f]{32})\b/g],
];
const looksReal = (k) => /\d/.test(k) && new Set(k.replace(/^[a-z]+[-_]/, "")).size >= 10 && !/(?:x{6}|your|example|placeholder)/i.test(k);
export function aiKeyInPage(html) {
  const t = String(html || "");
  for (const [who, re] of IN_PAGE) for (const m of t.matchAll(re)) if (looksReal(m[0])) return who;
  // Google's AIza keys are also used for maps, where they're made to be public: only with a call to Gemini.
  if (/generativelanguage\.googleapis\.com/i.test(t) && /\bAIza[\w-]{35}/.test(t)) return "Google";
  return "";
}
