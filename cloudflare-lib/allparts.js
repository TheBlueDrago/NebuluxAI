// Every part of a message gets its answer (owner 2026-12-25: asked "What is 17 x 24? Answer with just the number, then
// in one sentence explain why the sky is blue", Space and Nebula often left out the number). The stronger models work
// the first part out in their thinking, which nobody sees, and then only write about the rest. So a message that asks
// for more than one thing goes to the AI with a list of them (functions/.../chatCompletion.js), and a simple sum
// that's still missing at the end is added.

const ASK = /^(?:(?:and|also|then|next|after that|finally|lastly|plus|please|now|second(?:ly)?|third(?:ly)?|first(?:ly)?|can you|could you|would you|will you|i(?:'d| would) like you to|i want you to|tell me|in|with|using)\b[\s,:]*)*(?:(?:one|a|two|three|\d+|a few|short|single|simple|your own|plain)\s+)*(?:(?:sentences?|words?|lines?|paragraphs?|bullet points?|steps?|english)[\s,:]+)*(?:what|what's|whats|why|how|when|where|who|whom|whose|which|is|are|was|were|does|do|did|can|could|should|will|would|explain|describe|tell|give|list|name|write|calculate|compute|solve|work out|find|show|make|create|translate|compare|define|summari[sz]e|convert|suggest|recommend|draw|count|spell|rewrite|fix|check|prove|say|answer)\b/i;
// Only says how to answer ("Answer with just the number", "Keep it short"): it belongs to the part before it.
const HOW = /^(?:please\s+)?(?:(?:answer|reply|respond|write|give|show|say|explain|do|keep|make|use)\b(?:\s+(?:it|that|this|me|them|the answer|your answer|the result|only|just))*\s+(?:(?:with|in|as|to|using|only|just|short|brief|simple|under|about|max(?:imum)?|no more than)\b)|(?:just|only|no|without|in|with|using|under|max(?:imum)?)\b)[^?]*$/i;
const EXPLAINS = /\b(?:why|how|what|who|when|where|which|explain|describe|tell me|list|name|calculate|translate|compare|define|summari[sz]e)\b/i;

// The separate things a message asks for, in order: [] when it's only one (or it's code, or very long).
export function splitAsks(message) {
  const text = String(message || "").trim();
  if (!text || text.length > 1500 || /```|<\/?[a-z][^>]*>|[{};]\s*$/im.test(text)) return [];
  const chunks = text
    .split(/(?<=[?!.])\s+(?=\S)|\n+|[,;]?\s+(?=(?:and\s+)?then\b)|;\s+|[,;]?\s+(?=and\s+(?:also\s+)?(?:explain|describe|tell|give|list|name|write|calculate|translate|compare|what|why|how|when|where|who)\b)|,\s+(?=also\b)/i)
    .map((c) => c.replace(/^(?:[-*\u2022]|\(?\d{1,2}[.)])\s+/, "").replace(/^(?:and\s+)?then\b[\s,:]*/i, "").trim())
    .filter(Boolean);
  const asks = [];
  for (const c of chunks) {
    const how = asks.length > 0 && HOW.test(c) && !EXPLAINS.test(c);
    if (!how && (/\?["')\]]*$/.test(c) || ASK.test(c))) asks.push(c);
    else if (asks.length) asks[asks.length - 1] += (/[.?!]$/.test(asks[asks.length - 1]) ? " " : ", ") + c;
    // (anything before the first question is only the story around it)
  }
  return asks.length > 1 ? asks.slice(0, 12).map((a) => a.replace(/\s+/g, " ").slice(0, 300)) : [];
}

// A sum that stands on its own, "What is 17 x 24?": -> { sum: "17 x 24", is: "408" } or null.
const SUM = /(?:^|[\s"'(])(?:what(?:'s|\u2019s|s| is)|calculate|compute|how much is|solve|work out)\s+(-?\d[\d,]*(?:\.\d+)?)\s*(x|\u00D7|\*|times|multiplied by|plus|\+|minus|-|\u2212|divided by|\/|\u00F7)\s*(\d[\d,]*(?:\.\d+)?)\s*(?:=\s*)?(?=[?.!,;)"']|$)/i;
export function sumIn(message) {
  const m = SUM.exec(String(message || "").slice(0, 1500));
  if (!m) return null;
  const a = Number(m[1].replace(/,/g, "")), b = Number(m[3].replace(/,/g, "")), op = m[2].toLowerCase();
  const r = /^(?:x|\u00D7|\*|times|multiplied by)$/.test(op) ? a * b : /^(?:plus|\+)$/.test(op) ? a + b : /^(?:minus|-|\u2212)$/.test(op) ? a - b : b ? a / b : NaN;
  const n = Math.round(r * 1e4) / 1e4;
  // only results that can be written exactly
  if (!Number.isFinite(r) || Math.abs(r) > 1e12 || Math.abs(n - r) > 1e-9) return null;
  return { sum: `${m[1]} ${m[2]} ${m[3]}`, is: String(n) };
}
const says = (answer, n) => new RegExp(`(?<![\\d.])${n.replace(/[.-]/g, "\\$&")}(?!\\d|\\.\\d)`).test(String(answer || "").replace(/(\d)[,\u00A0\u202F ](?=\d{3}\b)/g, "$1").replace(/\\[,!]/g, ""));

// Goes to the AI right after the message (never from the app, so it can't be left out in a browser). "" for one question.
export function partsNote(message) {
  const asks = splitAsks(message);
  if (!asks.length) return "";
  const s = sumIn(message);
  return (
    `\n\n[Reminder for this answer: the message asks for ${asks.length} things. Your reply has to answer every one of them, in this order:\n` +
    asks.map((a, i) => `${i + 1}. ${a}${s && a.includes(s.sum) ? ` (${s.sum} = ${s.is})` : ""}`).join("\n") +
    "\nThe person sees only your reply, never your thinking. So write each answer down, also when you already worked it out or when it's only a number or a word. Leave none out, and don't mention this reminder.]"
  );
}

// At the end: the sum the person asked for, when the answer doesn't have it. "" when nothing is missing.
export function missedSum(message, answer) {
  if (!splitAsks(message).length || !String(answer || "").trim()) return "";
  const s = sumIn(message);
  return s && !says(answer, s.is) ? `${s.sum} = ${s.is}` : "";
}
