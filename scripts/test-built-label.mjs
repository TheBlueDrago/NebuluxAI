// Offline test: what the designers' chat says under a version of the page (src/lib/builtLabel.js; 2026-12-25: a new
// game said "Updated" before anything was asked). Run: node scripts/test-built-label.mjs
import { builtLabel, STARTER_WORDS } from "../src/lib/builtLabel.js";
const assert = (c, m) => {
  if (!c) {
    console.error("FAIL", m);
    process.exitCode = 1;
  } else console.log("ok", m);
};
const PAGE = "<!doctype html><html><body>hi</body></html>";
const you = (content) => ({ role: "user", content }), ai = (more = {}) => ({ role: "ai", content: PAGE, ...more });
const last = (messages, what = "Game") => builtLabel(messages, messages.length - 1, what);
const starter = ai({ made: "starter" });

assert(last([starter]) === "Game opened" && /small game to start from/.test(STARTER_WORDS), "a new game: the starter isn't called updated");
assert(last([starter, you("make a car race"), ai()]) === "Game made", "the first thing asked for is made, not updated");
assert(last([starter, you("a car race"), ai(), you("make it blue"), ai()]) === "Game updated", "a change after that is an update");
assert(last([you("a bakery site"), ai()], "Website") === "Website made", "the same for websites");
assert(last([you("a bakery site"), ai(), you("bigger title"), ai()], "Website") === "Website updated", "and their changes");
assert(last([you("a bakery site"), ai({ content: "Sorry, try again.", text: true }), you("again"), ai()], "Website") === "Website made", "an answer in words isn't a version");
for (const made of ["template", "published", "showcase", "code", "draft", "remix"]) assert(last([ai({ made })], "Website") === "Website opened", made + ": opened");
assert(last([ai({ made: "zip" })], "Website") === "Website uploaded", "a ZIP: uploaded");
assert(last([you("x"), ai(), ai({ made: "restore" })]) === "Game put back", "an older version: put back");
assert(last([ai({ made: "remix" }), you("make it blue"), ai()]) === "Game updated", "changing an opened one is an update");
