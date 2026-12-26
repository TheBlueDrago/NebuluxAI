import { isErrNote } from "./errNote.js";
// The recent conversation, sent with each new message so the AI can follow along ("make it
// shorter", "why?", "next question"). Error notes are left out, each message is capped,
// and only the latest fit under the total. Credits are charged for the reply, not this.
export const HISTORY_MESSAGES = 12;
export const HISTORY_EACH = 2000;
export const HISTORY_TOTAL = 12000;

// The messages that go along: [{ m, line }], oldest first.
function sent(messages) {
  const past = real(messages);
  const out = [];
  let total = 0;
  for (const m of past.slice(-HISTORY_MESSAGES).reverse()) {
    let t = String(m.content).replace(/ \(attached: [^)]*\)$/, "");
    if (t.length > HISTORY_EACH) t = t.slice(0, HISTORY_EACH) + " …";
    const line = `${m.role === "user" ? "User" : "Assistant"}: ${t}`;
    if (total + line.length > HISTORY_TOTAL) break;
    out.unshift({ m, line });
    total += line.length;
  }
  return out;
}

// What's in someone's connected apps only ever goes to Cloudflare's AI, never to Google's (the Privacy Policy, "Connected
// apps"). An answer that read an app says which (`used.read`). The next three questions may be about it, so they're answered
// by Cloudflare's AI too (`fromApps`, chatCompletion.js `cloudflareOnly`), and those answers are marked (`used.apps`),
// because they can repeat what was in the app. After that, every marked answer is left out of what's sent, and the chat is
// back on the AI they picked.
const APPS_NEAR = 6; // three questions and their answers
const real = (messages) => (messages || []).filter((m) => m && m.content && !isErrNote(m));
export const historyFromApps = (messages) => real(messages).slice(-APPS_NEAR).some((m) => !!m.used?.read?.length);
const APP_NOTE = "(An answer about their connected apps. It isn't shown here, to keep it private. If they ask about it, tell them to name the app in their question, so it's read again.)";
// The same messages without what came from an app: for later questions, and for when the AI is using a browser.
export const withoutApps = (messages) => (messages || []).map((m) => (m?.used?.read?.length || m?.used?.apps ? { ...m, content: APP_NOTE, used: undefined } : m));

export function historyBlock(messages) {
  const lines = sent(historyFromApps(messages) ? messages : withoutApps(messages)).map((x) => x.line);
  return lines.length ? `Conversation so far (use it as context and answer the latest message):\n\n${lines.join("\n\n")}\n\nLatest message:\n` : "";
}
