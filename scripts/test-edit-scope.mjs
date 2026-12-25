// Tiny changes in the Website and Game Designers change only what was asked (owner 2026-12-25: "if you ask the ai to
// change this tiny part in a game or website, it changes the whole website or changes something different than you
// asked"). Here the AI misbehaves on purpose. Run: node scripts/test-edit-scope.mjs
import { readFileSync } from "node:fs";
import { finishEdit, isSmall } from "../src/lib/designerEdit.js";
import { changesBetween, changedMarks, putBack, piecesOf, looksOnly, readReview, reviewPrompt, saysNumber } from "../src/lib/editScope.js";
import { withPreviewShim } from "../src/lib/previewShim.js";
import { editPrompt, partsFor, wantsUndo, versionBefore } from "../src/lib/editPrompt.js";
import { resolveIntent } from "../src/lib/buildIntent.js";
import { brokenScript } from "../src/lib/scriptCheck.js";
let failed = 0;
const assert = (c, m) => { if (!c) { console.error("FAIL", m); failed++; } else console.log("ok", m); };

const SITE = `<!DOCTYPE html>
<html><head><title>Golden Crust</title>
<style>
.btn { background: #b45309; color: #fff; padding: 12px; }
.hero { padding: 80px 20px; }
footer { background: #3b2314; }
</style></head>
<body>
<div class="hero"><h1>Golden Crust</h1><p>Fresh bread every day.</p><button class="btn">Order now</button></div>
<section id="menu"><h2>Our Menu</h2><p class="price">$5.00</p></section>
<footer><p>12 Baker Street</p></footer>
<script>
let open = false;
function toggle() { open = !open; }
</script>
</body></html>`;
const GAME = `<!DOCTYPE html>
<html><head><title>Star Dodge</title></head><body>
<div>Lives: <span id="lives">3</span></div><button id="play">Play</button><button id="again">Play again</button>
<script>
const player = { x: 0, size: 18, speed: 5, jumpForce: 9 };
const ROCK_SPEED = 3;
let lives = 3, score = 0;
function start() { lives = 3; score = 0; }
function draw() { ctx.fillStyle = "#8b8fa3"; ctx.fillText("Score " + score, 9, 9); }
</script></body></html>`;
const block = (a, b) => `<<<FIND\n${a}\n===\n${b}\n>>>`;
let asked = [], checks = [];
// answers: what the AI says each time it's asked again; check: what it says when asked which changes were extra
const run = (before, text, reply, { answers = [], check, what = "website" } = {}) => {
  asked = [], checks = [];
  return finishEdit({ before, reply, text, what, ask: async (note, page) => (asked.push({ note, page }), answers.shift() ?? ""), review: async (q) => (checks.push(q), check ?? "") });
};

// ---- what changed, and putting it back
{
  const after = SITE.replace("#b45309", "green").replace("80px 20px", "120px 20px").replace("Fresh bread every day.", "The best bread in town!").replace("<footer>", '<footer class="big">');
  const c = changesBetween(SITE, after);
  assert(c.length === 4 && c[0].where === "in the style of .btn" && c[2].words && !c[0].words, "each separate change is found, with where it is");
  assert(putBack(SITE, after, c, new Set([1, 2, 3])) === SITE.replace("#b45309", "green") && putBack(SITE, after, c, new Set([0, 1, 2, 3])) === SITE && putBack(SITE, after, c, new Set()) === after, "any of them can be put back, and the rest stays exactly");
  const big = readFileSync(new URL("../games/fruit-seas.html", import.meta.url), "utf8").replace(/\r\n/g, "\n"), t0 = Date.now();
  const one = changesBetween(big, big.replace("const ", "let "));
  assert(piecesOf(big).join("") === big && one.length === 1 && Date.now() - t0 < 1500, "quick on a big game too");
  assert(changesBetween(SITE, GAME) === null || changesBetween(SITE, GAME).length > 5, "another page isn't a small change");
}

// ---- an AI that changes other things too
{
  const reply = "I'll make it green.\n" + [block(".btn { background: #b45309;", ".btn { background: green;"), block(".hero { padding: 80px 20px; }", ".hero { padding: 120px 20px; }"), block("<p>Fresh bread every day.</p>", "<p>The best bread in town!</p>"), block("footer { background: #3b2314; }", "footer { background: #111; }")].join("\n") + "\nWhat I did:\n- Made the button green";
  const only = SITE.replace(".btn { background: #b45309;", ".btn { background: green;");
  let r = await run(SITE, "make the order button green", reply, { check: "EXTRA: 2, 3" });
  assert(r.html === only, "the button turns green and everything else is put back");
  assert(checks.length === 1 && /make the order button green/.test(checks[0]) && !/<html/.test(checks[0]) && !/best bread/.test(checks[0]), "the check gets what was asked and the changes, not the whole page (the changed words were already put back)");
  assert(/3 other things you didn't ask for, so I left those as they were/.test(r.note) && /What I did/.test(r.note), "and it says so");
  r = await run(SITE, "make the order button green", reply, { check: "" });
  assert(r.html.includes("Fresh bread every day.") && r.html.includes("background: green"), "without the check, words still can't change when only a look was asked for");
  r = await run(SITE, "make the order button green", reply, { check: "I'm not sure, maybe 2?" });
  assert(r.html.includes("background: green") && r.html.includes("120px"), "an answer that can't be read changes nothing by guessing");
  r = await run(SITE, "make the order button green", block(".btn { background: #b45309;", ".btn { background: green;"), { check: "EXTRA: 1" });
  assert(r.html === only && !checks.length, "one change needs no check");
}
{
  // the whole page again, nearly the same, with an extra in it
  const page = SITE.replace("Our Menu", "What we bake").replace("12 Baker Street", "12 Baker Street, open daily");
  const r = await run(SITE, "change the words Our Menu to say what we bake", "```html\n" + page + "\n```", { check: "EXTRA: 2", answers: [""] });
  assert(r.html === SITE.replace("Our Menu", "What we bake"), "a whole page with one extra in it: the extra goes back");
}
{
  // every change is something else: it has to try again, and then the page stays
  const wrong = [block("<h2>Our Menu</h2>", "<h2>Our Best Menu</h2>"), block(".hero { padding: 80px 20px; }", ".hero { padding: 10px; }")].join("\n");
  let r = await run(SITE, "the bread should cost $7", wrong, { check: "EXTRA: 1, 2", answers: [block("$5.00", "$7.00")] });
  assert(r.html === SITE.replace("$5.00", "$7.00") && /changed other things than what was asked/.test(asked[0].note) && asked[0].page === SITE, "all of it was something else: it tries again on the page as it was");
  r = await run(SITE, "the bread should cost $7", wrong, { check: "EXTRA: 1, 2", answers: [wrong] });
  assert(!r.html && /changed something other than what you asked for, so I kept your website as it was/.test(r.note), "twice wrong: the page stays as it was, and it says so");
}
{
  // far too much for a small change
  const many = "<html><body>" + Array.from({ length: 90 }, (_, i) => `<p class="a">Line ${i}</p>\n`).join("") + "</body></html>";
  const reply = Array.from({ length: 90 }, (_, i) => block(`<p class="a">Line ${i}</p>`, `<p class="b">Row ${i}</p>`)).join("\n");
  let r = await run(many, "make line 4 blue", reply, { answers: [block('<p class="a">Line 4</p>', '<p class="a" style="color:blue">Line 4</p>')], check: "EXTRA: none" });
  assert(r.html === many.replace('<p class="a">Line 4</p>', '<p class="a" style="color:blue">Line 4</p>') && /big part/.test(asked[0].note), "changing 90 places for one line: it has to do it again, smaller");
  r = await run(many, "make line 4 blue", reply, { answers: [reply] });
  assert(!r.html && /kept your website as it was/.test(r.note), "or nothing changes");
}
{
  // games: numbers they wrote are never put back, code never breaks
  const reply = [block('<span id="lives">3</span>', '<span id="lives">5</span>'), block("let lives = 3, score = 0;", "let lives = 5, score = 0;"), block("function start() { lives = 3; score = 0; }", "function start() { lives = 5; score = 0; }"), block("const ROCK_SPEED = 3;", "const ROCK_SPEED = 6;")].join("\n");
  let r = await run(GAME, "give me 5 lives instead of 3", reply, { what: "game", check: "EXTRA: 1, 2" });
  assert(r.html.includes('<span id="lives">5</span>') && r.html.includes("let lives = 5") && r.html.includes("ROCK_SPEED = 3;"), "5 lives everywhere, and the rocks keep their speed");
  assert(saysNumber("give me 5 lives", { was: "3", now: "5" }) && !saysNumber("give me 5 lives", { was: "3", now: "6" }) && !saysNumber("make it faster", { was: "3", now: "6" }), "only a number they wrote counts");
  const linked = [block("const ROCK_SPEED = 3;", "const ROCK_SPEED = 3; const RED = `red"), block('ctx.fillStyle = "#8b8fa3";', "ctx.fillStyle = `;")].join("\n");
  r = await run(GAME, "make the rocks red", linked, { what: "game", check: "EXTRA: 1" });
  assert(r.html ? !brokenScript(r.html) : true, "taking a change out never leaves code that can't run");
}

// ---- answers without a change
{
  let r = await run(SITE, "bigger title", "You're welcome! It looks great.");
  assert(!r.html && r.note === "You're welcome! It looks great." && !asked.length, "just talk stays talk: nothing is forced");
  r = await run(SITE, "make the title bigger", "Which title do you mean?");
  assert(!r.html && /Which title/.test(r.note) && !asked.length, "a question back is shown");
  r = await run(SITE, "make the title bigger", "Done! I've made the title bigger.", { answers: [block("<h1>", '<h1 style="font-size:4rem">')] });
  assert(r.html.includes('<h1 style="font-size:4rem">') && /didn't change anything/.test(asked[0].note), '"Done!" without a change: it has to really do it');
  r = await run(SITE, "make the title bigger", "", { answers: ["Done!"] });
  assert(!r.html && /didn't change anything, so your website is the same/.test(r.note), "an empty answer never ends in silence");
  r = await run(SITE, "make the title bigger", "Done!\n" + block("<h1>Golden Crust</h1>", "<h1>Golden Crust</h1>") + "\nWhat I did:\n- Made it bigger", { answers: [""] });
  assert(!r.html && !/Made it bigger/.test(r.note), "an edit that puts the same thing back doesn't claim it did something");
}

// ---- what the AI is told
{
  const p = editPrompt({ what: "game", html: GAME, text: "make the player jump higher", earlier: ["make the background warmer"] });
  assert(!/3D BY DEFAULT|ALWAYS respond with a single complete|genuinely playable|visually polished/i.test(p) && /that change is your whole job/.test(p), "a change doesn't come with the orders for building a new game");
  assert(p.indexOf("make the background warmer") > p.indexOf("They're all done already") && p.trim().lastIndexOf("make the player jump higher") > p.indexOf("make the background warmer"), "earlier requests are marked as done, and what's asked now comes last");
  assert(p.includes(GAME) && /jumpForce: 9/.test(partsFor(GAME, "make the player jump higher")[0] || ""), "it's shown the line it's about");
  assert(partsFor(SITE, "make the Order now button green").join() === '<button class="btn">Order now</button>', "or the button");
  const web = editPrompt({ what: "website", html: SITE, text: "make the title bigger", earlier: [] });
  assert(!/EARLIER REQUESTS/.test(web) && !/Blackhole/.test(web) && /ONLY IF THE CHANGE NEEDS/.test(web), "a website's change too");
  for (const f of ["components/WebsiteDesigner.jsx", "pages/chat/GamesDesigner.jsx"]) {
    const src = readFileSync(new URL("../src/" + f, import.meta.url), "utf8");
    assert(/editMode \? editPrompt\(\{/.test(src) && /review: async \(question\)/.test(src) && /wantsUndo\(text\)/.test(src) && !/\$\{SYSTEM\}[^`]*Latest request/.test(src), `${f.split("/").pop()} works this way`);
  }
}
assert(looksOnly("make the button green") && looksOnly("make the text color red") && !looksOnly("change the button to say 'Go'") && !looksOnly("add a red button") && !looksOnly("make the background darker and add stars"), "requests about looks are told apart");
assert([...readReview("EXTRA: 2, 3", 4)].join() === "1,2" && readReview("EXTRA: none", 4).size === 0 && readReview("EXTRA: 9", 4) === null && readReview("maybe 2", 4) === null && /EXTRA:/.test(reviewPrompt("x", changesBetween(SITE, SITE.replace("5", "6")))), "the check's answer is read strictly");
assert(["make the player faster", "make the header more modern", "make the title nicer", "make the jump better"].every(isSmall) && !["Make the whole site look more modern", "Make the site work great on phones", "add smooth animations", "improve the wording", "make the game harder and better everywhere"].some(isSmall), "one part of it is a small change, the whole of it isn't");
{
  // a longer list of changes: what's on it stays, what isn't goes back
  const long = "I have a few things. First the price of the bread is wrong, it has to be $7.00 and not $5.00. Then the address in the footer is old, we moved to 48 Mill Road last month so please put the new one there. That's all for now, the rest of the page is perfect the way it is, I like it a lot.";
  const r = await run(SITE, long, [block("$5.00", "$7.00"), block("12 Baker Street", "48 Mill Road"), block("<h2>Our Menu</h2>", "<h2>Our Fresh Menu</h2>")].join("\n"), { check: "EXTRA: 1" });
  assert(r.html === SITE.replace("$5.00", "$7.00").replace("12 Baker Street", "48 Mill Road"), "a longer list: only the things on it change");
}

// ---- the preview shows what changed
{
  const m = changedMarks(SITE, SITE.replace("$5.00", "$7.00").replace(".btn { background: #b45309;", ".btn { background: green;"));
  assert(m.html.includes('<p data-nx-changed class="price">$7.00</p>') && (m.html.match(/data-nx-changed/g) || []).length === 1 && m.show.join() === ".btn", "the changed price is marked, and the button's style is pointed at");
  assert(changedMarks(SITE, SITE) === null && changedMarks("", SITE) === null && changedMarks(SITE, SITE.replace("let open = false", "let open = true")) === null, "nothing to point at: no marks");
  assert(changedMarks(SITE, SITE.replace(".btn {", ".btn:hover { color: red; }\n.btn {")).show.includes(".btn"), "a hover style points at the button");
  const doc = withPreviewShim(m.html, { place: { y: 640.4, show: ["</script>", ".btn"] } });
  assert(/var y=640,/.test(doc) && !/show=\["<\/script/.test(doc) && doc.startsWith("<!DOCTYPE html>"), "the preview is told where it was, safely");
  assert(!/nebulux-place/.test(withPreviewShim(SITE)), "published pages and games don't get any of it");
  let code = "";
  for (const s of doc.matchAll(/<script>([\s\S]*?)<\/script>/g)) { try { new Function(s[1]); } catch (e) { code += e.message; } }
  assert(!code, "and its script runs " + code);
}

// ---- "undo that"
assert(["undo", "Undo that please", "go back", "put it back how it was", "change it back to the old version", "can you undo the last change", "revert it", "I want the previous version back"].every(wantsUndo), "undo is understood");
assert(["add a go back button", "undo the red color on the title", "go back to the menu when I press Escape", "make an undo button"].every((t) => !wantsUndo(t)), "only when that's all they say");
assert(versionBefore(["A", "B", "C"]) === "B" && versionBefore(["A", "B", "C", "B"]) === "A" && versionBefore(["A"]) === null, "each undo goes one version further back");

// ---- a request, or only a question?
const YES = ["make the title blue", "The title is too small. Can you fix it?", "when the player dies, show Game Over", "where it says Hello put Hi", "can we make the button bigger?", "add a contact form?", "do the title in red", "How it works section should be blue", "How about a darker background?", "could you change the title?", "When I press space nothing happens", "What does this do? Make it red.", "yes", "Nice! Now make the car red"];
const NO = ["what does this button do?", "why is the title red", "how can I change the title myself?", "where is the menu", "what should the title say", "explain how the score works", "does it work on phones?", "thanks!", "I love it", "looks great", "should I add a menu?"];
assert(YES.every((t) => resolveIntent(t, "build").build), "requests are done: " + YES.filter((t) => !resolveIntent(t, "build").build).join(" | "));
assert(NO.every((t) => !resolveIntent(t, "build").build), "questions and thanks change nothing: " + NO.filter((t) => resolveIntent(t, "build").build).join(" | "));
if (failed) { console.log(`\n${failed} failed`); process.exit(1); }
