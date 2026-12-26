// What the AI is told when a website or game that's already there has to change (Website and Game Designers). It used to
// get the instructions for building a new one too ("ALWAYS build a complete document", "make it modern and polished",
// "3D BY DEFAULT") and every earlier request, so a tiny change came with others nobody asked for (owner 2026-12-25).
import { editNote } from "./htmlEdits.js";
import { readPage } from "./exactEdit.js";

const TOOLS = {
  website: `- Forms: what visitors enter reaches the owner's Messages by itself. Give every field a label. Never ask for passwords, card numbers or ID numbers.
- Sign in with Google: <button data-nx-signin>Sign in with Google</button>, <button data-nx-signout>Sign out</button>; parts only for signed-in visitors get data-nx-signed-in, parts for the others data-nx-signed-out; <span data-nx-user="name"></span> shows who it is; in scripts NebuluxAuth.user, NebuluxAuth.signIn(), NebuluxAuth.signOut() and NebuluxAuth.onChange(fn). It works once the site is published. Never Firebase, Supabase, Google's own SDK or a password form.
- An AI chat for visitors: NebuluxAI.chat("question") or NebuluxAI.chat([{ role: "user", content: "..." }]) gives a Promise of the reply text. Never another AI service, and never an API key in the page, not even one they give you: anyone could copy it. Label the chat so visitors know it's an AI. Say, outside the code, that it answers for real once the website is published and they add their own AI key in Dashboard, AI API.
- Payments, only when they ask for a "buy" or checkout button: products go in <script type="application/json" id="nebulux-products">[{"id":"basic","name":"Basic","price":"9.99","currency":"USD"}]</script> and a buy button calls parent.postMessage({ type: 'nebulux-checkout', productId: 'basic', quantity: 1 }, '*'). Never another company's checkout or a card form.
- No other scripts, services or keys from outside.`,
  game: `- Everything runs inside this one document: no files, scripts or services from outside (Three.js from cdnjs is fine when the game already uses it).
- A new action needs a key AND a button for phones, like the ones the game has.
- Progress is saved in localStorage under the key the game already uses: don't rename it. The player's name is window.nebulux && window.nebulux.username.
- Don't turn a flat game into 3D, or a 3D game into a flat one, unless that's what they ask.`,
};

const COMMON = new Set("the a an and or of to in on at for with my your our this that these those it its is are be make made change changed set turn put add remove delete take please can you could would i want need like just only more less very much bit little so from into as by than then page website site web game part thing one all every some any new old same different color colour size text word words title heading button link image picture section bigger smaller larger big small red blue green yellow orange purple pink black white gray grey dark light darker lighter bright brighter faster slower higher lower up down left right top bottom middle center instead when where which what who how nothing else anything everything don't dont do not keep leave".split(" "));
// What a request calls it -> what a game's script usually calls it.
const ALSO = [
  [/\b(?:fast(?:er)?|slow(?:er)?|speed|quick(?:er)?|speed(?:y|ier))\b/i, ["speed", "vel", "velocity", "accel", "spd"]],
  [/\bjump(?:s|ing|ed)?\b/i, ["jump"]],
  [/\b(?:bigger|smaller|larger|size|huge|tiny)\b/i, ["size", "radius", "scale"]],
  [/\b(?:health|lives|life|hp|hearts?)\b/i, ["hp", "health", "lives", "life"]],
  [/\b(?:hard(?:er)?|eas(?:y|ier)|difficult(?:y)?)\b/i, ["difficulty", "spawn", "rate"]],
  [/\b(?:shoot(?:s|ing)?|fire|bullets?|gun)\b/i, ["bullet", "bullets", "fire", "shoot", "cooldown"]],
  [/\b(?:gravity|float(?:y|ier)?|falls?|falling)\b/i, ["gravity", "grav"]],
  [/\b(?:colou?r|red|blue|green|yellow|orange|purple|pink|black|white|gold)\b/i, ["color", "colour", "fill", "fillstyle"]],
  [/\b(?:time|timer|clock|seconds?|longer|countdown)\b/i, ["time", "timer", "duration", "seconds"]],
  [/\b(?:score|points?)\b/i, ["score", "points"]],
];
const wordsIn = (s) => String(s).toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
const cut = (s, n) => (s.length > n ? s.slice(0, n) : s);

// The parts of the page that have the same words as the request, copied exactly: it helps the AI find the right one.
export function partsFor(html, text) {
  const page = readPage(html), src = page.src;
  const ask = new Set(wordsIn(text).filter((w) => w.length > 2 && !COMMON.has(w)));
  const says = [...String(text).matchAll(/["\u201C\u2018']([^"\u201D\u2019']{2,80})["\u201D\u2019']/g)].map((m) => m[1].toLowerCase().trim());
  const kind = [[/\bbuttons?\b/i, (e) => e.tag === "button" || /btn|button/i.test(e.attrs)], [/\blinks?\b|\bmenu\b|\bnav/i, (e) => e.tag === "a"], [/\btitle|head(?:ing|line)\b/i, (e) => /^h[1-3]$/.test(e.tag)], [/\bfooter\b/i, (e) => e.tag === "footer"], [/\bimages?|pictures?|photos?\b/i, (e) => e.tag === "img"]].filter(([re]) => re.test(text)).map(([, is]) => is);
  const found = [];
  for (const e of page.els) {
    if (["html", "head", "body", "script", "style", "meta", "link", "title", "br"].includes(e.tag) || e.svg) continue;
    const code = src.slice(e.start, e.end), words = code.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
    if (words.length > 160) continue;
    const have = new Set(wordsIn(words + " " + e.attrs.replace(/[-_]/g, " ")));
    let score = says.some((s) => words.toLowerCase().includes(s)) ? 6 : 0;
    for (const w of ask) if (have.has(w) || have.has(w.replace(/s$/, ""))) score += 2;
    if (score && kind.some((is) => is(e))) score += 2;
    if (score) found.push({ score, code: cut(code.trim(), 320), e });
  }
  found.sort((a, b) => b.score - a.score || a.code.length - b.code.length);
  const parts = [], used = [];
  for (const f of found) {
    if (parts.length >= 4 || f.score < found[0].score - 2) break;
    if (used.some((u) => (u.start <= f.e.start && u.end >= f.e.end) || (f.e.start <= u.start && f.e.end >= u.end))) continue;
    used.push(f.e);
    parts.push(f.code);
  }
  // Lines of the game's script with the same words in their names: "make the player jump higher" -> jumpForce
  // (a button, a heading or a picture that was found on the page: the script has nothing to do with it)
  if (parts.length && kind.length) return parts;
  const also = ALSO.filter(([re]) => re.test(text)).map(([, names]) => new Set(names)), lines = [];
  for (const s of page.scripts) {
    for (const raw of src.slice(s.open, s.close).split("\n")) {
      const line = raw.trim();
      if (!line || line.length > 240 || /^(?:\/\/|\/?\*)/.test(line)) continue;
      const names = new Set(wordsIn(line.replace(/([a-z\d])([A-Z])/g, "$1 $2").replace(/_/g, " ")));
      const said = [...ask].filter((w) => names.has(w) || names.has(w.replace(/(?:s|ing|ed)$/, ""))).length, meant = also.filter((set) => [...set].some((w) => names.has(w))).length;
      // (a number is set there: most small changes to a game are one number)
      if (said || meant) lines.push({ n: 3 * said + 2 * meant + (/[:=]\s*-?[\d.]+/.test(line) ? 1 : 0), line });
    }
  }
  lines.sort((a, b) => b.n - a.n);
  return [...parts, ...[...new Set(lines.map((l) => l.line))].slice(0, parts.length ? 4 : 8)];
}

export function editPrompt({ what = "website", html, text, earlier = [], steer = "", more = "" }) {
  const parts = more ? [] : partsFor(html, text);
  return (
    `You change a ${what} that's already finished. The person asks for one change, and that change is your whole job: afterwards the ${what} looks, reads and works exactly as before, apart from what they asked for. ` +
    `Don't improve, tidy, modernise or add anything else, also when you see something you'd do differently.\n\n${editNote(what)}\n\n` +
    `ONLY IF THE CHANGE NEEDS ONE OF THESE (don't add them on your own):\n${TOOLS[what] || TOOLS.website}\n\n` +
    `Current ${what} HTML:\n${html}\n\n` +
    (earlier.length ? `EARLIER REQUESTS. They're all done already. Never do them again: they're only here so you know what "it" or "that one" means.\n${earlier.map((u) => `- ${cut(String(u).replace(/\s+/g, " "), 300)}`).join("\n")}\n\n` : "") +
    (parts.length ? `Parts of the ${what} with the same words, copied exactly (skip the ones that aren't what they mean):\n${parts.join("\n")}\n\n` : "") +
    steer +
    `THE CHANGE TO MAKE NOW: ${text}\n\n` +
    (more ||
      `First decide which part they mean and what's the smallest edit that does it. Then write one short sentence for them, the edit block${"(s)"}, and "What I did:" with one short bullet ("- ...") for each thing you changed, often just one. Plain text, no code in the explanation.`)
  );
}

// "Undo that", "put it back": the version from before, without the AI (it can't see the old one).
const POLITE = /^(?:(?:please|pls|can you|could you|ok|okay|no|nope|wait|oh|actually|just|now|hey)[\s,.!]+)*/i;
const UNDO = /^(?:undo(?:\s+(?:that|this|it|the last (?:change|edit|one|thing)|my last (?:change|edit)|(?:what|the change|the thing) you (?:just )?(?:did|made|changed)|your last (?:change|edit)))?|(?:go|change it|change that|put it|put that|switch it|turn it|bring it|roll it|roll|take it) back(?:\s+(?:to )?(?:how|what|the way|like) it was(?: before)?|\s+to (?:the )?(?:last|previous|old|earlier|original)(?: (?:version|one|website|site|game))?|\s+to before)?|revert(?:\s+(?:that|it|this|the last change))?(?: back)?|(?:restore|bring back|use|give me|i want) the (?:last|previous|old|earlier) (?:version|one)(?: back)?)(?:\s+(?:please|pls|now|again))*[\s.!]*$/i;
export const wantsUndo = (text) => UNDO.test(String(text || "").trim().replace(POLITE, ""));
// versions: the page's versions, oldest first, the last one is on the screen. -> the one from before it, or null.
export function versionBefore(versions) {
  const now = versions[versions.length - 1];
  for (let i = versions.indexOf(now) - 1; i >= 0; i--) if (versions[i] !== now) return versions[i];
  return null;
}
