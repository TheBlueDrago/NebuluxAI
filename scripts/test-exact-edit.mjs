// Offline test: a small change in the Website or Game Designer changes exactly what was asked, where people can see
// it, and nothing else (owner 2026-12-25: "Change the title to Hello Moon, change nothing else" only changed the
// hidden <title> tag). The reading of the request and the change itself (src/lib/exactEdit.js), the AI's edit blocks
// (htmlEdits.js), and the checks before a change is shown (designerEdit.js). Run: node scripts/test-exact-edit.mjs
import { readFileSync } from "node:fs";
import { smallEdit, readSmallEdit, newWords, withoutTail, titleFix, readPage, shownTitle } from "../src/lib/exactEdit.js";
import { applyEdits, hasEditBlocks, editNote } from "../src/lib/htmlEdits.js";
import { finishEdit, wantsRebuild, isSmall, keptShare } from "../src/lib/designerEdit.js";
import { brokenScript } from "../src/lib/scriptCheck.js";
import { editReplyNote } from "../src/lib/buildReply.js";
const assert = (c, m) => {
  if (!c) {
    console.error("FAIL", m);
    process.exitCode = 1;
  } else console.log("ok", m);
};

const SPACE = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Exploring the Wonders of Space</title>
  <meta name="description" content="A journey through space.">
  <meta property="og:title" content="Exploring the Wonders of Space">
  <style>h1 { color: #fff } .title::after { content: "Exploring the Wonders of Space" }</style>
</head>
<body>
  <nav><a class="logo" href="#top">Cosmos</a> <a href="#planets">Planets</a></nav>
  <!-- <h1>Old heading</h1> -->
  <header id="top">
    <h1 class="hero">
      Exploring the Wonders of Space
    </h1>
    <p>Exploring the Wonders of Space starts here.</p>
    <button onclick="go('planets')">Explore Now</button>
  </header>
  <section id="planets"><h2>Planets</h2><p>Eight of them &amp; counting.</p></section>
  <footer>&copy; 2026 Exploring the Wonders of Space</footer>
  <script>
    function go(id) { document.getElementById(id).scrollIntoView(); }
  </script>
</body>
</html>`;

// what changed between two pages, line by line
const diff = (a, b) => {
  const x = a.split("\n"), y = b.split("\n");
  if (x.length !== y.length) return ["(lines added or removed)"];
  return x.flatMap((l, i) => (l === y[i] ? [] : [`${l.trim()} => ${y[i].trim()}`]));
};

// ---- the reported message, on a page like the reported one ----
{
  const r = smallEdit(SPACE, "Change the title to Hello Moon, change nothing else.");
  assert(r && /<h1 class="hero">\s+Hello Moon\s+<\/h1>/.test(r.html), "the heading people see says Hello Moon");
  assert(/<title>Hello Moon<\/title>/.test(r.html) && /og:title" content="Hello Moon"/.test(r.html), "and so do the browser tab and shared links");
  const d = diff(SPACE, r.html);
  assert(d.length === 3, `nothing else changed (${d.length} lines: ${d.join(" | ")})`);
  assert(/The title is now "Hello Moon"/.test(r.note) && /big heading/.test(r.note) && /Left everything else/.test(r.note), "the reply says what changed");
}

// ---- how people write it ----
const TITLES = {
  "Change the title to Hello Moon": "Hello Moon",
  "change the title to 'hello moon'": "hello moon",
  'Change the title to "Hello Moon".': "Hello Moon",
  "Please change the main heading to “Hello Moon” and don't change anything else": "Hello Moon",
  "can you change the title of the page to Hello Moon?": "Hello Moon",
  "Could you please set the headline to Hello Moon, keep everything else the same": "Hello Moon",
  "Make the title say Hello Moon": "Hello Moon",
  "make the big title say \"Hello, Moon!\"": "Hello, Moon!",
  "The title should be Hello Moon. Leave everything else as it is.": "Hello Moon",
  "Rename the title to Salt and Pepper": "Salt and Pepper",
  "change the website's title to Nova's Bakery": "Nova's Bakery",
  "Just change the title to Beauty and the Beast please": "Beauty and the Beast",
  "Change the page title text to HELLO MOON": "HELLO MOON",
  "change my site title to 24 Hour Pizza": "24 Hour Pizza",
  "Change the title to こんにちは": "こんにちは",
  'Change the title from "Exploring the Wonders of Space" to "Hello Moon"': "Hello Moon",
};
for (const [ask, want] of Object.entries(TITLES)) {
  const r = smallEdit(SPACE, ask);
  const p = r && readPage(r.html), el = p && shownTitle(p);
  const says = el ? r.html.slice(el.open, el.close).trim() : null;
  assert(says === want, `"${ask}" -> ${JSON.stringify(says)}`);
}

// ---- anything that can be read another way is the AI's job ----
for (const ask of [
  "Change the title to something more fun",
  "change the title to red",
  "Change the title to Red",
  "Change the title to Comic Sans",
  "change the title to be bigger",
  "Change the title to 40px",
  "Change the title to Spanish",
  "Change the title to hello moon", // could be a style or a description: the AI writes it, and the check below makes sure it shows
  "Change the title to Hello Moon and make it blue",
  "Change the title to Hello Moon, then add a contact form",
  "Change the title to Hello Moon. Also make the background dark",
  "Change the title and the subtitle",
  "Change the title color to Blue",
  "Change the color of the title to Blue",
  "Make the title bold",
  "Add a title that says Hello Moon",
  "Change the font of \"Explore Now\" to \"Arial\"",
  "Change the color of \"Explore Now\" to \"red\"",
  "Change the header to Hello Moon with a rocket next to it",
  "What is the title?",
  "Hello Moon",
  "",
  "Make it better",
  "Change the subtitle to Hello Moon",
  "Change the name of the second planet to Hello Moon",
]) assert(smallEdit(SPACE, ask) === null, `left to the AI: "${ask}"`);

// ---- words for words ----
{
  let r = smallEdit(SPACE, 'Change "Explore Now" to "Start the trip"');
  assert(r && r.html.includes(">Start the trip</button>") && diff(SPACE, r.html).length === 1, "a button's words change, and only they do");
  r = smallEdit(SPACE, "change the button 'EXPLORE NOW' to 'Blast off!', nothing else");
  assert(r && r.html.includes(">Blast off!</button>") && diff(SPACE, r.html).length === 1, "upper or lower case doesn't matter (pages can show words in capitals)");
  r = smallEdit(SPACE, "Change Explore Now to Start the Trip");
  assert(r && r.html.includes(">Start the Trip</button>"), "without quotes too, when the old words are the whole of a button");
  r = smallEdit(SPACE, "replace the word \"Planets\" with \"Worlds\"");
  assert(r && r.html.includes('href="#planets">Worlds</a>') && r.html.includes('id="planets"><h2>Worlds</h2>') && diff(SPACE, r.html).length === 2, "every place it shows, and never the links and ids behind it");
  assert(/all 2 places/.test(r.note), "and the reply says how many places");
  r = smallEdit(SPACE, 'change "Eight of them & counting." to "Eight <3"');
  assert(r && r.html.includes("<p>Eight &lt;3</p>"), "special characters are written so they show, and can't become code");
  assert(smallEdit(SPACE, 'change "Dragons" to "Unicorns"') === null, "words that aren't on the page: the AI");
  assert(smallEdit(SPACE, 'change "Old heading" to "New"') === null && smallEdit(SPACE, 'change "content" to "New"') === null, "never words in a comment, the styles or the code");
  r = smallEdit(SPACE, "Change Exploring the Wonders of Space to Hello Moon");
  assert(r && /Hello Moon starts here/.test(r.html) && /<title>Hello Moon</.test(r.html), "old words to new words also change the tab");
  assert(/content: "Exploring the Wonders of Space"/.test(r.html), "and leave the styles alone");
}
{
  const code = `<h1>Shop</h1><button class="tab">Cakes</button><script>document.querySelectorAll(".tab").forEach(b => { if (b.textContent === "Cakes") b.click(); });</script>`;
  assert(smallEdit(code, 'change "Cakes" to "Pies"') === null, "words that the page's script looks for go to the AI, so the button keeps working");
  const form = `<title>Shop</title><h1>Shop</h1><input placeholder="Your email" value="Your email"><input type="submit" value="Send">`;
  let r = smallEdit(form, 'change "Your email" to "Email address"');
  assert(r && r.html.includes('placeholder="Email address" value="Your email"'), "the hint in an empty box");
  r = smallEdit(form, 'change "Send" to "Say \\"hi\\""'.replace(/\\"/g, "'"));
  assert(r && r.html.includes(`value="Say 'hi'"`), "the words on a form's button");
}

// ---- headings with a styled part, line breaks and pictures ----
{
  const t = (h1, ask = "Change the title to Hello Moon") => {
    const r = smallEdit(`<title>x</title><body>${h1}<p>a</p></body>`, ask);
    return r && r.html.replace(/^<title>[^<]*<\/title><body>|<p>a<\/p><\/body>$/g, "");
  };
  assert(t(`<h1>Exploring the Wonders of <span class="glow">Space</span></h1>`) === `<h1>Hello <span class="glow">Moon</span></h1>`, "the glowing last word stays the glowing last word");
  assert(t(`<h1><em>Exploring</em> Space</h1>`) === `<h1><em>Hello</em> Moon</h1>`, "a styled first word stays first");
  assert(t(`<h1>Exploring the <b>Wonders</b> of Space</h1>`) === `<h1>Hello <b>Moon</b></h1>`, "one in the middle");
  assert(t(`<h1>Exploring<br>Space</h1>`) === `<h1>Hello Moon</h1>`, "a line break doesn't leave an empty line");
  assert(t(`<h1><svg viewBox="0 0 1 1"><title>Rocket</title><path d="M0 0"/></svg> Space</h1>`) === `<h1><svg viewBox="0 0 1 1"><title>Rocket</title><path d="M0 0"/></svg> Hello Moon</h1>`, "a picture in the heading stays");
  assert(t(`<h1><span>Exploring</span><span>Space</span></h1>`) === null, "two styled parts: the AI decides");
  assert(t(`<h1 data-x="a>b">Space</h1>`) === `<h1 data-x="a>b">Hello Moon</h1>`, "a > inside an attribute doesn't confuse it");
  assert(t(`<h1></h1>`) === null, "a heading that a script fills in later: the AI");
  const two = `<title>Nova</title><nav><h1 class="logo">Nova</h1></nav><main><h1>Fresh bread every day</h1></main>`;
  assert(smallEdit(two, "Change the title to Hello Moon").html === `<title>Hello Moon</title><nav><h1 class="logo">Hello Moon</h1></nav><main><h1>Fresh bread every day</h1></main>`, "with two big headings, the one the tab is named after");
  const nav = `<title>Nova Bakery</title><nav><h1>N</h1></nav><main><h1>Fresh bread every day</h1></main>`;
  assert(smallEdit(nav, "Change the heading to Hello Moon").html.includes("<main><h1>Hello Moon</h1>"), "else the first one outside the menu bar");
  const crlf = SPACE.replace(/\n/g, "\r\n");
  const r = smallEdit(crlf, "Change the title to Hello Moon");
  assert(r && r.html.replace(/\r\n/g, "\n") === smallEdit(SPACE, "Change the title to Hello Moon").html && (r.html.match(/\r\n/g) || []).length === (crlf.match(/\r\n/g) || []).length, "Windows line endings stay as they are");
}

// ---- games ----
const GAME = `<!DOCTYPE html><html><head><title>Star Catch</title></head><body>
<div id="over" class="hidden"><h1>Game Over</h1></div>
<div id="start"><h1>STAR CATCH</h1><button id="play">Play</button></div>
<canvas id="c"></canvas>
<script>
const SAVE_KEY = "Star Catch";
const save = () => localStorage.setItem(SAVE_KEY, JSON.stringify({ best }));
let best = 0;
function draw() {
  ctx.fillText("STAR CATCH", 40, 40);
  ctx.fillText('Score: ' + best, 40, 80);
}
</script></body></html>`;
{
  const r = smallEdit(GAME, "Change the title to Hello Moon, change nothing else.", { what: "game" });
  assert(r && r.html.includes('<div id="start"><h1>Hello Moon</h1>') && r.html.includes('ctx.fillText("Hello Moon", 40, 40)') && r.html.includes("<title>Hello Moon</title>"), "a game's title changes on the start screen, on the canvas and on the tab");
  assert(r.html.includes('SAVE_KEY = "Star Catch"') && r.html.includes("<h1>Game Over</h1>"), "but never the name its progress is saved under, or the Game Over screen");
  assert(diff(GAME, r.html).length === 3 && !brokenScript(r.html), "nothing else changed, and the code still runs");
  const s = smallEdit(GAME, `Change the title to "Nova's \\"Big\\" Day"`.replace(/\\"/g, '"'), { what: "game" });
  assert(s === null || !brokenScript(s.html), "quotes in the new title can't break the code");
  const a = smallEdit(GAME.replace(`fillText("STAR CATCH"`, `fillText('STAR CATCH'`), `Change the title to Nova's Day`, { what: "game" });
  assert(a && a.html.includes(`fillText('Nova\\'s Day'`) && !brokenScript(a.html), "an apostrophe is written so the script still runs");
  const canvas = `<title>Star Catch</title><canvas></canvas><script>const TITLE = "Star Catch"; ctx.fillText(TITLE, 1, 1); load("Star Catch");</script>`;
  const c = smallEdit(canvas, "Change the title to Hello Moon", { what: "game" });
  assert(c && c.html === `<title>Hello Moon</title><canvas></canvas><script>const TITLE = "Hello Moon"; ctx.fillText(TITLE, 1, 1); load("Star Catch");</script>`, "a title that's only drawn by the script");
  const div = `<title>Star Catch</title><div id="menu"><div class="logo">Star Catch</div><p>Tap to play</p></div><script>1</script>`;
  assert(smallEdit(div, "Change the title to Hello Moon", { what: "game" }).html.includes('<div class="logo">Hello Moon</div><p>Tap to play</p>'), "a title in a plain box");
  const jsx = `<title>App</title><div id="root"></div><script type="text/babel">const App = () => <main><h1 className="big">Star Catch</h1></main>;</script>`;
  assert(smallEdit(jsx, "Change the title to Hello Moon").html.includes('<h1 className="big">Hello Moon</h1>'), "a page made by its script");
  const built = `<title>Star Catch</title><script>box.innerHTML = '<h1 style="font-size:' + (n>=4?21:34) + 'px">' + pick.name + '</h1>';</script>`;
  assert(smallEdit(built, "Change the title to Hello Moon", { what: "game" }) === null, "a heading that the code puts together is left to the AI");
}

// ---- reading requests ----
assert(withoutTail("Change the title to Hello Moon, but keep everything else exactly the same!") === "Change the title to Hello Moon", "\"keep everything else the same\" isn't part of the new title");
assert(withoutTail("Change nothing else") && smallEdit(SPACE, "Change nothing else") === null && withoutTail("Make it blue") === "Make it blue", "and a request is never emptied");
assert(newWords("Hello Moon") === "Hello Moon" && newWords('"make it so"') === "make it so" && newWords("hello moon") === null && newWords("Bold") === null && newWords("The Red Planet") === "The Red Planet", "new words: in quotes, or written like a title");
assert(readSmallEdit("Change the title to Hello Moon\nand add a map") === null, "more than one line: the AI");
assert(newWords("Sunny Crumb and make it red") === null && newWords("Bread and Butter") === "Bread and Butter", "\"and make it…\" is a second request, \"Bread and Butter\" isn't");

// ---- the AI's edit blocks ----
const block = (f, r) => `<<<FIND\n${f}\n===\n${r}${r ? "\n" : ""}>>>`;
{
  let r = applyEdits(SPACE, block("Exploring the Wonders of Space", "Hello Moon"));
  assert(r.failed.length === 1 && r.failed[0].times > 1 && r.html === SPACE, "words that are in the page several times aren't guessed at (this changed only the <title> tag before)");
  r = applyEdits(`<head><title>Space</title></head><body><h1>Space</h1></body>`, block("Space", "Moon"));
  assert(r.html === `<head><title>Moon</title></head><body><h1>Moon</h1></body>` && !r.failed.length, "the tab and one place on the page: both change");
  r = applyEdits(SPACE, block(`<h2>Planets</h2>`, `<h2>Worlds</h2>`));
  assert(r.html.includes("<h2>Worlds</h2>") && !r.failed.length, "one exact place");
  r = applyEdits(SPACE, block(`<button onclick="go('planets')">\n   Explore   Now</button>`, "x"));
  assert(r.failed.length === 1 || r.html.includes("x"), "different spacing");
  r = applyEdits(SPACE.replace(/\n/g, "\r\n"), block(`<h1 class="hero">\n      Exploring the Wonders of Space\n    </h1>`, `<h1 class="hero">Hello Moon</h1>`));
  assert(!r.failed.length && r.html.includes(`<h1 class="hero">Hello Moon</h1>`), "Windows line endings don't stop an edit");
  r = applyEdits(SPACE, block(`<p>Eight of them &amp; counting.</p>`, "") + "\n" + block("<h2>Planets</h2>", "<h2>Worlds</h2>"));
  assert(!r.failed.length && !r.html.includes("Eight of them") && r.html.includes("<h2>Worlds</h2>"), "taking something out (an empty replacement), and the next edit still works");
  r = applyEdits(SPACE, block("", "junk"));
  assert(r.html === SPACE && r.failed.length === 1, "an empty FIND never puts something at the top of the page");
  r = applyEdits(`<body><a>Buy</a><a>Buy</a></body>`, block("<a>Buy</a>", "<a>Get</a>"), { every: true });
  assert(r.html === `<body><a>Get</a><a>Get</a></body>`, "\"every button\" changes every one");
  r = applyEdits(`<head><title>Hi $& there</title></head><body><p>Hi</p></body>`, block("<p>Hi</p>", "<p>$& $1 $$</p>"));
  assert(r.html.includes("<p>$& $1 $$</p>"), "dollar signs in the new code are only dollar signs");
  assert(hasEditBlocks("Sure!\n<<<FIND \na\n===\nb\n>>>") && !hasEditBlocks("just text >>>"), "blocks are recognised");
  assert(editReplyNote(`Sure!\n${block("a", "b")}\n${block("c", "")}\nWhat I did:\n- it`) === "Sure!\n\nWhat I did:\n- it", "and left out of the explanation");
}
assert(/CHANGE ONLY WHAT WAS ASKED/.test(editNote("game")) && /Current game HTML/.test(editNote("game")) && /words people SEE/.test(editNote("website")), "the AI is told to change only what was asked, and what \"the title\" means");

// ---- the whole way, with a made-up AI ----
const asked = [];
const run = async (before, text, replies, what = "website") => {
  asked.length = 0;
  const left = [...replies];
  return finishEdit({ before, text, what, reply: left.shift(), ask: async (note, page) => { asked.push({ note, page }); return left.length ? left.shift() : ""; } });
};
{
  // the AI answers as it did in the report: it only changes the title tag
  let r = await run(SPACE, "change the title to hello moon", [`Sure!\n${block("<title>Exploring the Wonders of Space</title>", "<title>Hello Moon</title>")}\nWhat I did:\n- Changed the title`]);
  assert(r.html && /<h1 class="hero">\s+Hello Moon\s+<\/h1>/.test(r.html) && !asked.length, "the AI only changed the hidden tag: the heading people see is changed too");
  r = await run(SPACE, "change the title to hello moon", [block("Exploring the Wonders of Space", "Hello Moon"), block(`<h1 class="hero">\n      Exploring the Wonders of Space\n    </h1>`, `<h1 class="hero">Hello Moon</h1>`)]);
  assert(asked.length === 1 && /in the page \d times/.test(asked[0].note) && asked[0].page === SPACE && r.html.includes(`<h1 class="hero">Hello Moon</h1>`) && !r.left, "an edit that fits several places is asked for again, and lands in the right one");
  r = await run(SPACE, "make the button say something fun", [block("<button>Explore</button>", "x")]);
  assert(asked.length === 1 && r.left === 1 && !r.html, "an edit that can't be placed after two tries is said, and nothing changes");
  assert(titleFix(SPACE, SPACE.replace(/Explore Now/, "Go"), "change the button to Go") === null, "a change that isn't about the title is left alone");
}
{
  // a small change, and the AI writes a whole new page
  const other = SPACE.replace(/<header[\s\S]*<\/section>/, "<main><h1>Hello Moon</h1><p>All new words, a new look and new parts.</p></main>").replace("color: #fff", "color: red");
  let r = await run(SPACE, "change the title to hello moon, change nothing else", ["```html\n" + other + "\n```", block(`<h1 class="hero">\n      Exploring the Wonders of Space\n    </h1>`, `<h1 class="hero">Hello Moon</h1>`)]);
  assert(asked.length === 1 && /only a small change/.test(asked[0].note) && r.html.includes("Explore Now") && r.html.includes(`<h1 class="hero">Hello Moon</h1>`), "a rebuilt page isn't used for a small change: only the change is asked for again");
  r = await run(SPACE, "change the title to hello moon, change nothing else", ["```html\n" + other + "\n```", "```html\n" + other + "\n```"]);
  assert(!r.html && /kept your website as it was/.test(r.note), "still a rebuilt page: the old one stays, and the reply says so");
  r = await run(SPACE, "Make the whole site look more modern", ["Sure!\n```html\n" + other + "\n```"]);
  assert(r.html === other && !asked.length, "a change to the whole page may come as a whole page");
  const near = SPACE.replace("Explore Now", "Go Now");
  r = await run(SPACE, "make the button say go now", ["```html\n" + near + "\n```"]);
  assert(r.html === near && !asked.length, "a whole page that is the old one with only that change is fine");
}
{
  // code that can't run any more
  const bad = block(`ctx.fillText('Score: ' + best, 40, 80);`, `ctx.fillText('Points: ' + best, 40, 80;`);
  let r = await run(GAME, "say points instead of score", [bad, block(`ctx.fillText('Points: ' + best, 40, 80;`, `ctx.fillText('Points: ' + best, 40, 80);`)], "game");
  assert(asked.length === 1 && /can't run/.test(asked[0].note) && r.html.includes("'Points: ' + best, 40, 80);") && !brokenScript(r.html), "an edit that breaks a game's code is put right before it's shown");
  r = await run(GAME, "say points instead of score", [bad, "sorry"], "game");
  assert(!r.html && /kept your game as it was/.test(r.note), "or the old version stays");
  r = await run(GAME, "say points instead of score", [bad]);
  const stopped = await finishEdit({ before: GAME, text: "x", what: "game", reply: bad, ask: async () => null });
  assert(stopped === null, "Stop stops it");
  r = await run(SPACE, "is this ok?", ["Yes, it looks good!"]);
  assert(r.note === "Yes, it looks good!" && !r.html, "an answer without code is only an answer");
}
assert(["Start over", "Build a website for a small bakery", "make me a new website about dogs", "Create a racing game", "redesign the whole site", "I want a completely different game", "remake it from scratch", "Build a warm, inviting website for a small bakery and café: a big hero photo"].every(wantsRebuild), "requests for a new page are recognised");
assert(["Change the title to Hello Moon", "make a contact page", "add a game section", "redesign the header", "make me a shop section", "Add a new section", "make the website title bigger", "create a page for reviews", "build a menu for the site", "Make it look more modern"].every((t) => !wantsRebuild(t)), "and changes to the page aren't mistaken for them");
assert(isSmall("make the button red") && isSmall("Make the whole site blue but change nothing else") && !isSmall("Make the site work great on phones") && !isSmall("Build a website for a shop"), "small changes are told from big ones");
assert(keptShare(SPACE, SPACE) === 1 && keptShare(SPACE, "<p>x</p>") < 0.05, "how much of a page was kept");
assert(brokenScript("<script>let a = ;</script>") && !brokenScript(`<script type="application/json">{"a":</script><script type="module">import x from "y"</script><script src="x.js">let a = ;</script><script>if (1) { run() }</script>`), "code that can't run is noticed, data and modules are left alone");

// ---- both designers use it ----
for (const [f, what] of [["components/WebsiteDesigner.jsx", "website"], ["pages/chat/GamesDesigner.jsx", "game"]]) {
  const src = readFileSync(new URL("../src/" + f, import.meta.url), "utf8");
  assert(/smallEdit\(/.test(src) && /finishEdit\(\{/.test(src) && src.includes(`editPrompt({ what: "${what}"`) && /wantsRebuild\(text\)/.test(src), `${f.split("/").pop()} makes small edits this way`);
  assert(!/output the FULL updated HTML document every time/.test(src), `${f.split("/").pop()} doesn't ask for the whole ${what} on every change`);
}
