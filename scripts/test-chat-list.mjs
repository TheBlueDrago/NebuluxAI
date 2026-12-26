// Offline test: names cut at whole words in the sidebar (src/lib/fitWords.js), the favorite AI in the numbers on the
// new-chat screen (src/lib/favoriteModel.js), the share window, the logo, and Study mode with every AI (all from the
// 2026-12-25 list). Run: node scripts/test-chat-list.mjs
import { readFileSync } from "node:fs";
import { fitWords } from "../src/lib/fitWords.js";
import { favoriteModel, ENOUGH_MESSAGES } from "../src/lib/favoriteModel.js";
const assert = (c, m) => {
  if (!c) {
    console.error("FAIL", m);
    process.exitCode = 1;
  } else console.log("ok", m);
};
const read = (p) => readFileSync(new URL("../src/" + p, import.meta.url), "utf8").replace(/\r\n/g, "\n");

// ---- whole words
const wide = (t) => t.length * 10; // every letter 10 wide
assert(fitWords("Black holes", 200, wide) === "Black holes", "a name that fits stays whole");
assert(fitWords("Explain photosynthesis to a class", 200, wide) === "Explain…" && fitWords("Explain photosynthesis to a class", 260, wide) === "Explain photosynthesis to…", "a longer one ends at a whole word");
assert(fitWords("Bread, butter, and jam", 90, wide) === "Bread…" && fitWords("Salt - and pepper", 80, wide) === "Salt…", "no comma or dash is left before the dots");
assert(fitWords("Photosynthesis", 60, wide) === "", "one long word: left to the browser");
for (const w of [70, 110, 150, 190, 230]) {
  const got = fitWords("How do I make sourdough bread at home", w, wide);
  assert(wide(got) <= w && "How do I make sourdough bread at home".startsWith(got.replace("…", "")) && /^(|.*[a-zA-Z]…)$/.test(got) && ("How do I make sourdough bread at home " + " ").includes(got.replace("…", "") + " "), `${w}: "${got}" fits and no word is cut`);
}
assert(fitWords(undefined, 100, wide) === "", "no name");
const bar = read("components/ClaudeSidebar.jsx");
assert(/<WordCut text=\{String\(c\.title \|\| ""\)\}/.test(bar) && /title=\{shown === text \? undefined : text\}/.test(read("components/WordCut.jsx")), "the sidebar uses it, and the whole name shows when you point at a cut one");

// ---- the favorite AI
const day = 86400000, t0 = Date.UTC(2026, 11, 1, 18);
const on = (d, m, n = 1) => Array.from({ length: n }, (_, i) => [t0 + d * day + i * 60000, m, 100]);
assert(favoriteModel([]) === "" && favoriteModel(on(0, "a", ENOUGH_MESSAGES - 1)) === "", `under ${ENOUGH_MESSAGES} messages there's no favorite yet`);
assert(favoriteModel(on(0, "a", 5)) === "a", "from then on there is");
const weeks = [...on(0, "galaxy"), ...on(1, "galaxy"), ...on(2, "galaxy"), ...on(3, "galaxy")];
assert(favoriteModel([...weeks, ...on(4, "ai", 6)]) === "galaxy", "a few quick tries of another AI on one day don't change it");
assert(favoriteModel([...weeks, ...on(4, "ai", 2), ...on(5, "ai"), ...on(6, "ai"), ...on(7, "ai"), ...on(8, "ai")]) === "ai", "using another one day after day does");
assert(favoriteModel([...on(0, "a", 3), ...on(0, "b", 4)]) === "b" && favoriteModel([...on(0, "a", 3), ...on(1, "b", 3)]) === "b", "as many days: the one with more messages, then the latest");
assert(/favoriteModel\(msgs\)/.test(read("components/code/CodeStats.jsx")), "the new-chat screen uses it");

// ---- sharing a chat: nothing is shared before you say so, and who can open it is said once, the same everywhere
const share = read("lib/shareChat.js"), host = read("components/DialogHost.jsx");
assert(!/createShare|share-chat/.test(bar) && /Create link/.test(host) && /Cancel/.test(host), "the share window asks first");
assert(/signed in to Nebulux AI can read it/.test(share) && !/can read this chat/.test(share + host), "it says who can open the link, without the old line that said anyone can");
assert(/kind: c\.kind === "code" \? "code" : "chat"/.test(bar), "a Nebulux Code chat is shared as one (Pro and up can open those)");

// ---- the logo opens the home page, also when you're signed in ("/" goes to the chat then)
assert(/<Route path="\/home" element=\{<Home stay \/>\} \/>/.test(read("App.jsx")) && /<button onClick=\{go\(\(\) => shell\.navigate\("\/home"\)\)\}[^>]*aria-label="Nebulux AI home page">/.test(bar), "the logo in the app opens /home");
const lay = read("components/PublicLayout.jsx");
assert(/<Link to=\{home\}/.test(lay) && /to\.startsWith\("\/#"\) \? home \+ to\.slice\(1\) : to/.test(lay), "and so do the logo and Questions on the public pages");

// ---- Study mode
const box = read("components/ChatBox.jsx");
assert(/studyBlock\(studyModeOn\(\)\)/.test(box) && !/selectedAi === "ai" && <StudyModeButton/.test(box) && /<StudyModeButton \/>/.test(box), "Study mode works with every AI in a normal chat");
