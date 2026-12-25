// Does a message ask for a change, or is it only a question or a comment? A question never changes someone's website or
// game, and a request always does (owner: "make it so that the ai actually listens to you"). It used to look only at
// the first word and the last "?", so "The title is too small. Can you fix it?" and "when the player dies, show
// Game Over" got words back instead of the change.
const BUILD_VERBS =
  /\b(build|make|create|add|change|update|remove|delete|implement|write|fix|generate|code|design|edit|replace|redesign|improve|turn|put|set|move|resize|style|rename|convert|refactor|do it|go ahead|start)\b/i;
const DO = "(?:build|make|create|add|change|update|remove|delete|write|fix|generate|design|edit|replace|redesign|improve|turn|put|set|move|resize|style|rename|convert|show|hide|give|let|use|swap|switch|insert|include|center|centre|align|color|colour|enlarge|shrink|increase|decrease|raise|lower|speed up|slow down|take (?:out|off|away)|get rid of|bring|keep|stop|start over|undo|redo|translate|shorten|lengthen|animate|round|bold|underline|link)";
const REQUEST = new RegExp(
  `^(?:(?:ok|okay|and|also|then|now|so|but|well|yes|yeah|yep|hey|hi|hello|please|pls|plz|just|maybe|oh|no)[\\s,.!]+)*(?:` +
    `(?:can|could|would|will)\\s+(?:you|u|ya)\\b|(?:can|could|shall)\\s+(?:we|i|it|they)\\s+(?:please\\s+)?(?:have|get|also have|${DO})\\b(?!.*\\bmyself\\b)|` +
    `how about\\b|what if (?:we|you|it|the)\\b|why (?:don'?t|not) (?:we|you)?\\s*${DO}\\b|let'?s\\b|i(?:'d| would)? (?:want|need|like|love|wish)\\b|${DO}\\b|do (?:it|that|this|the|a|an|another|one|some|my|both|all|the same)\\b)`,
  "i"
);
const QUESTION_START = /^(?:what|why|how|when|where|who|which|is|are|does|do|did|should|explain|tell me|describe)\b/i;
// "when the player dies, show...", "where it says Hello put Hi": not a question (but "where is the button" is one)
const WHEN_THEN = /^(?:when|where)\s+(?!(?:is|are|was|were|do|does|did|can|could|will|would|should|has|have|am)\b)/i;
// "The How it works part should be bigger": what has to be different
const SHOULD = /\b(?:should|must|needs? to|has to|ought to)\s+(?:also\s+|not\s+|only\s+|always\s+|never\s+)*(?:be|say|have|look|go|show|open|read|start|stop|move|jump|get|give|take|cost|work|link|play|come|appear|disappear|stay|fit|turn|change|fall|shoot|run|spin|end)\b/i;
const ASKS_WHAT_SHOULD = /^(?:what|which|who|how|why|when|where)\s+(?:should|must|do|does|did|is|are|can|could|would|will)\b/i;
const PRAISE = /^(?:(?:oh|wow|ok|okay|yes|yay|haha|lol)[\s,!.]+)*(?:thanks?(?: (?:you|so much|a lot))*|thx|ty|nice(?: (?:one|work|job))?|cool|great(?: (?:work|job))?|awesome|amazing|perfect|beautiful|good (?:job|work)|well done|wow|i (?:really )?(?:love|like) (?:it|this|that)|(?:it |this |that )?looks? (?:so |really |very )?(?:good|great|nice|amazing|awesome|perfect|cool|beautiful)|that'?s (?:perfect|great|good|nice|awesome|it))(?: (?:now|so much|a lot|very much))*[\s!.:)<3]*$/i;

export function isQuestion(text) {
  const t = String(text || "").trim();
  if (PRAISE.test(t)) return true; // "I love it, thanks!": nothing to change
  if (/\bplease\b/i.test(t)) return false;
  const parts = t.split(/(?<=[.!?])\s+|\n+/).map((s) => s.trim()).filter(Boolean);
  // One sentence that asks for a change is enough: "The title is too small. Can you fix it?"
  if (parts.some((p) => REQUEST.test(p) || (!p.endsWith("?") && !ASKS_WHAT_SHOULD.test(p) && (SHOULD.test(p) || WHEN_THEN.test(p))))) return false;
  return t.endsWith("?") || QUESTION_START.test(t);
}

// Build mode (the two designers): builds unless the user is only asking a question.
// Discuss mode (the chats): only the message's first word and last "?" count, and it has to ask for something to be made.
export function resolveIntent(text, mode) {
  if (mode === "build") return { build: !isQuestion(text) };
  const t = String(text || "").trim();
  const question = !/^(?:can|could|would|will) you\b|\bplease\b/i.test(t) && (t.endsWith("?") || QUESTION_START.test(t));
  return { build: !question && BUILD_VERBS.test(t) };
}
