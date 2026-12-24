// One short AI answer: Google Gemini, or Cloudflare's AI when Gemini is busy or down (the Terms and Privacy
// Policies say it that way). For the helpers that aren't a chat: the reply to a support email
// (functions/api/support-reply.js) and "Ask Nebula" on Nebulux Sites (functions/v1/sites-help.js). The chats
// themselves use chatCompletion.js, which has the same backup.
export const GEMINI_MODELS = ["gemini-3.6-flash", "gemini-3.8-flash"];
export const BACKUP_MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";

export const canAnswer = (env) => !!(env && (env.GEMINI_API_KEY || env.AI));

// messages: [{ role: "user" | "assistant", content }], the last one from the user. -> the text, or "".
export async function shortAnswer(env, { system, messages, maxTokens = 700 }) {
  if (env.GEMINI_API_KEY) {
    for (const model of GEMINI_MODELS) {
      try {
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
          method: "POST",
          headers: { "content-type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: system }] },
            contents: messages.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] })),
            generationConfig: { maxOutputTokens: maxTokens },
          }),
          signal: AbortSignal.timeout(25000),
        });
        if (!res.ok) continue;
        const j = await res.json();
        const text = ((j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts) || [])
          .filter((p) => p.text && !p.thought)
          .map((p) => p.text)
          .join("")
          .trim();
        if (text) return text;
      } catch {
        // Try the next model.
      }
    }
  }
  if (env.AI) {
    try {
      const r = await env.AI.run(BACKUP_MODEL, { messages: [{ role: "system", content: system }, ...messages], max_tokens: maxTokens });
      return String((r && r.response) || "").trim();
    } catch {
      // Both are busy.
    }
  }
  return "";
}
