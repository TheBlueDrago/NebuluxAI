// Offline test: a message sent while the AI is still writing goes out right away in every chat (Chat,
// Code, Website Designer, Game Designer): the AI stops, is told what it was doing, and answers the new
// message. Nothing waits in a queue (owner, 2026-11-02). Run: node scripts/test-send-now.mjs
import { readFileSync } from "node:fs";
const assert = (c, m) => {
  if (!c) {
    console.error("FAIL", m);
    process.exitCode = 1;
  } else console.log("ok", m);
};
const read = (p) => readFileSync(new URL("../src/" + p, import.meta.url), "utf8");
for (const f of ["components/ChatBox.jsx", "components/CodePage.jsx", "components/WebsiteDesigner.jsx", "pages/chat/GamesDesigner.jsx"]) {
  const src = read(f);
  const send = (src.match(/const send = (?:async )?\(\) => \{[\s\S]*?\n {4}if \(loading\) \{([\s\S]*?)\n {4}\}/) || [])[1] || "";
  const name = f.split("/").pop();
  assert(send && /q\.setSteer\(/.test(send) && /stop\(/.test(send) && /runPrompt\(text/.test(send), `${name}: a message sent mid-reply stops it and is sent now`);
  assert(!/q\.push\(/.test(src) && !/isAfterMsg/.test(src), `${name}: nothing is put in a queue`);
}
const hook = read("hooks/useSteer.js");
assert(!/queue\b.*=|push|isAfterMsg|shouldQueue/.test(hook), "there's no message list left at all");
for (const f of ["components/WebsiteDesigner.jsx", "pages/chat/GamesDesigner.jsx"]) {
  const src = read(f), rule = /\(data\?\.error && e\.response\.status < 500\) \|\| e\?\.response\?\.status === 503/;
  assert(rule.test(src) && !/outOfCredits/.test(src), `${f.split("/").pop()}: "You've hit your 5-hour limit" is shown as it is, not as "something went wrong"`);
}
assert(/d\?\.sessionLimit\) finishActivity\(key, "out"/.test(read("lib/aiStream.js")), "a message refused for the limit gets the limit mark beside its chat");
assert(/once you're done \("after you finish…"\), finish what you were doing first, then do that too/.test(hook), "the AI is told to finish first, then do an \"after you finish\" request");
