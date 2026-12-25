// Small wording changes in the Website and Game Designers, made straight in the page's own code (owner 2026-12-25:
// "Change the title to Hello Moon, change nothing else" only changed the hidden <title> tag, and the heading people
// see stayed as it was). Only requests that can be read in one way are done here: a new title in quotes or written
// Like This, or "change 'these words' to 'those words'" when those words really are on the page. Everything else
// goes to the AI. Apart from the words that were asked for, the page stays the same, character for character.

import { brokenScript } from "./scriptCheck.js";

// ---- the page's words, and where each one sits in the code ----

const VOID = new Set("area base br col embed hr img input link meta param source track wbr".split(" "));
const RAW = new Set(["script", "style", "textarea", "title", "noscript", "template"]);
const INLINE = new Set("span em strong b i u mark small font a".split(" "));

// Where a tag that starts before `from` ends (just after its ">"), quotes respected. -1: it never does.
function tagEnd(html, from) {
  let quote = "";
  for (let i = from; i < html.length; i++) {
    const c = html[i];
    if (quote) {
      if (c === quote) quote = "";
    } else if (c === '"' || c === "'") quote = c;
    else if (c === ">") return i + 1;
  }
  return -1;
}

const isHidden = (attrs) => /\shidden(?=[\s=/>]|$)/i.test(attrs) || /display\s*:\s*none/i.test(attrs) || /\sclass\s*=\s*["'][^"']*(?:^|[\s"'])(?:hidden|hide|d-none|sr-only|visually-hidden)(?=[\s"'])/i.test(attrs);

// -> { texts: [{ start, end, el }], els: [{ tag, attrs, start, open, close, end, parent }], scripts, title }
export function readPage(html) {
  const src = String(html || "");
  const texts = [], els = [], scripts = [], stack = [];
  let title = null;
  const addText = (start, end) => {
    if (/\S/.test(src.slice(start, end))) texts.push({ start, end, el: stack[stack.length - 1] || null });
  };
  let i = 0;
  while (i < src.length) {
    const lt = src.indexOf("<", i);
    addText(i, lt < 0 ? src.length : lt);
    if (lt < 0) break;
    if (src.startsWith("<!--", lt)) {
      const e = src.indexOf("-->", lt + 4);
      i = e < 0 ? src.length : e + 3;
      continue;
    }
    const m = /^<(\/?)([a-zA-Z][^\s/>]*)/.exec(src.slice(lt, lt + 80));
    if (!m) {
      const skip = src[lt + 1] === "!" || src[lt + 1] === "?" ? src.indexOf(">", lt) : lt;
      i = skip < 0 ? src.length : skip + 1;
      continue;
    }
    const end = tagEnd(src, lt + m[0].length);
    if (end < 0) break;
    const tag = m[2].toLowerCase();
    if (m[1]) {
      const at = stack.map((e) => e.tag).lastIndexOf(tag);
      if (at >= 0) {
        while (stack.length > at) {
          const el = stack.pop();
          el.close = lt;
          el.end = stack.length === at ? end : lt;
        }
      }
      i = end;
      continue;
    }
    const parent = stack[stack.length - 1] || null;
    const attrs = src.slice(lt + m[0].length, end - 1);
    const el = { tag, attrs, start: lt, open: end, close: src.length, end: src.length, parent, hidden: !!parent?.hidden || isHidden(attrs), svg: tag === "svg" || !!parent?.svg };
    els.push(el);
    if (RAW.has(tag)) {
      const close = new RegExp(`</${tag}\\s*>`, "ig");
      close.lastIndex = end;
      const c = close.exec(src);
      el.close = c ? c.index : src.length;
      el.end = c ? c.index + c[0].length : src.length;
      if (tag === "script") scripts.push(el);
      if (tag === "title" && !el.svg && !title) title = el;
      i = el.end;
      continue;
    }
    if (VOID.has(tag) || (el.svg && /\/\s*$/.test(attrs))) el.close = el.end = end;
    else stack.push(el);
    i = end;
  }
  return { src, texts, els, scripts, title };
}

const NAMED = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", copy: "\u00A9", rsquo: "\u2019", lsquo: "\u2018", rdquo: "\u201D", ldquo: "\u201C", ndash: "\u2013", mdash: "\u2014", hellip: "\u2026" };
const decode = (s) => String(s).replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (all, e) => (e[0] === "#" ? String.fromCodePoint(Math.min(0x10ffff, parseInt(e[1] === "x" || e[1] === "X" ? e.slice(2) : e.slice(1), e[1] === "x" || e[1] === "X" ? 16 : 10) || 32)) : NAMED[e.toLowerCase()] || all));
const plain = (s) => decode(s).replace(/\s+/g, " ").trim();
const same = (a, b) => plain(a).toLowerCase() === plain(b).toLowerCase();
const forHtml = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const forAttr = (s, quote) => forHtml(s).replace(quote === "'" ? /'/g : /"/g, quote === "'" ? "&#39;" : "&quot;");

const inside = (el, t) => t.start >= el.open && t.end <= el.close;
const textsOf = (page, el) => page.texts.filter((t) => inside(el, t));
const wordsOf = (page, el) => plain(textsOf(page, el).map((t) => page.src.slice(t.start, t.end)).join(" "));
const within = (el, tags) => { for (let p = el; p; p = p.parent) if (tags.has(p.tag)) return true; return false; };

// Several changes to the code at once, from the last one to the first so the places stay right.
function splice(src, changes) {
  let out = src;
  for (const c of [...changes].sort((a, b) => b.start - a.start)) out = out.slice(0, c.start) + c.text + out.slice(c.end);
  return out;
}
// New words in one piece of text, keeping the spaces and line breaks around it.
function reword(src, t, words) {
  const raw = src.slice(t.start, t.end);
  return { start: t.start, end: t.end, text: /^\s*/.exec(raw)[0] + forHtml(words) + (words ? /\s*$/.exec(raw)[0] : "") };
}

// New words for a whole heading, button or line. Plain words are simple. When one part of it is styled
// (<h1>Exploring <span class="glow">Space</span></h1>) the style stays on the same part. Anything more
// complicated -> null, and the AI does it.
function rewordAll(page, el, words) {
  const src = page.src, list = textsOf(page, el);
  if (!list.length) return null;
  if (list.length === 1) return [reword(src, list[0], words)];
  const own = list.filter((t) => t.el === el), styled = list.filter((t) => t.el !== el);
  const breaks = page.els.filter((e) => e.tag === "br" && e.start >= el.open && e.end <= el.close);
  // "Exploring<br>Space": the new words go in one line
  if (!styled.length) return [reword(src, list[0], words), ...list.slice(1).map((t) => ({ start: t.start, end: t.end, text: "" })), ...breaks.map((b) => ({ start: b.start, end: b.end, text: "" }))];
  const part = styled[0]?.el;
  if (styled.length !== 1 || !part || part.parent !== el || !INLINE.has(part.tag) || breaks.length) return null;
  const w = words.split(" "), first = styled[0].start < own[0].start;
  const accent = w.length === 1 ? words : first ? w[0] : w[w.length - 1];
  const rest = w.length === 1 ? "" : first ? w.slice(1).join(" ") : w.slice(0, -1).join(" ");
  const lead = own[0];
  const changes = [{ ...reword(src, styled[0], accent) }];
  own.forEach((t) => changes.push({ start: t.start, end: t.end, text: t === lead && rest ? (first ? " " + forHtml(rest) : /^\s*/.exec(src.slice(t.start, t.end))[0] + forHtml(rest) + " ") : "" }));
  return changes;
}

// ---- words that a script puts on the screen ----

const letters = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// The words as they can be written in the code: &amp; for &, any spaces, straight or curly quotes. Upper or lower
// case doesn't matter: a page can show "Order now" as "ORDER NOW".
function pattern(words, { whole = false } = {}) {
  const body = [...words.trim()].map((c) => (/\s/.test(c) ? "\u0000" : c === "&" ? "(?:&amp;|&)" : /['\u2019\u2018]/.test(c) ? "(?:['\u2019\u2018]|&#39;|&apos;|&rsquo;|&lsquo;)" : /["\u201C\u201D]/.test(c) ? "(?:[\"\u201C\u201D]|&quot;|&ldquo;|&rdquo;)" : c === "<" ? "&lt;" : c === ">" ? "(?:&gt;|>)" : letters(c))).join("").replace(/\0+/g, "(?:\\s|&nbsp;)+");
  return whole ? new RegExp(`^\\s*${body}\\s*$`, "iu") : new RegExp(`(?<![\\p{L}\\p{N}])${body}(?![\\p{L}\\p{N}])`, "giu");
}
const SHOWS = /(?:\b(?:fill|stroke|draw|center|centre|put|print)\w*\(|\.(?:textContent|innerText|innerHTML)\s*=|\bdocument\.title\s*=|\b(?:game_?|main_?|app_?|site_?)?(?:title|heading|headline)\w*["']?\s*[:=])\s*$/i;
// Every quoted text in the scripts that is exactly these words: { start, end, quote, shown } (shown: it's put on the
// screen; the others can be names the code depends on, like the key a game's progress is saved under).
function inScripts(page, words) {
  const out = [];
  const re = new RegExp(`(["'\`])\\s*${[...words.trim()].map((c) => (/\s/.test(c) ? "\\s+" : letters(c))).join("")}\\s*\\1`, "gi");
  for (const s of page.scripts) {
    const code = page.src.slice(s.open, s.close);
    let m;
    re.lastIndex = 0;
    while ((m = re.exec(code))) {
      const before = code.slice(Math.max(0, m.index - 60), m.index);
      out.push({ start: s.open + m.index, end: s.open + m.index + m[0].length, quote: m[1], shown: SHOWS.test(before) && !/[=!]=+\s*$/.test(before) });
    }
  }
  return out;
}
const quoted = (words, q) => q + String(words).replace(/\\/g, "\\\\").replaceAll(q, "\\" + q).replace(/\$\{/g, "\\${").replace(/<\/(script)/gi, "<\\/$1") + q;

// ---- the title people see ----

const NOT_A_TITLE = /^(?:game over|you (?:win|won|lose|lost|died)|paused?|settings|menu|options|how to play|loading|level \d+|victory|defeat|high scores?|leaderboard)\b/i;
const HEADS = new Set(["h1", "h2", "h3", "h4", "h5", "h6"]);
// "Exploring Space | Cosmos" -> the part in front, which is the page's own title
const mainPart = (t) => plain(t).split(/\s+[|\u2013\u2014\u00B7\u2022-]\s+/)[0].trim();

// The page's title as people see it: the h1 that says the same as the tab, else the first h1 on the page, else
// (games often use a plain box) the one thing on the page that says the same as the tab.
export function shownTitle(page) {
  const tab = page.title ? mainPart(page.src.slice(page.title.open, page.title.close)) : "";
  const h1 = page.els.filter((e) => e.tag === "h1" && !e.hidden && wordsOf(page, e) && !NOT_A_TITLE.test(wordsOf(page, e)));
  const match = tab && h1.find((e) => same(wordsOf(page, e), tab));
  if (match) return match;
  const main = h1.filter((e) => !within(e.parent, new Set(["nav", "footer"])));
  if (main.length) return main[0];
  if (h1.length) return h1[0];
  if (!tab) return null;
  // the innermost element that says exactly what the tab says
  const boxes = page.els.filter((e) => !e.hidden && !RAW.has(e.tag) && !["html", "body", "head"].includes(e.tag) && same(wordsOf(page, e), tab));
  const inner = boxes.filter((e) => !boxes.some((o) => o !== e && o.start >= e.open && o.end <= e.close));
  return inner.find((e) => HEADS.has(e.tag)) || inner[0] || null;
}

const tabWords = (page) => (page.title ? plain(page.src.slice(page.title.open, page.title.close)) : "");

// The tab's name and the title in shared links: `to` in place of `from` when they have it, else (all) `to` itself.
function tabChanges(page, from, to, { all = false } = {}) {
  const changes = [];
  if (page.title) {
    const raw = page.src.slice(page.title.open, page.title.close);
    const next = from && pattern(from).test(raw) ? raw.replace(pattern(from), () => forHtml(to)) : all ? forHtml(to) : raw;
    if (next !== raw) changes.push({ start: page.title.open, end: page.title.close, text: next });
  }
  const tab = tabWords(page);
  for (const e of page.els) {
    if (e.tag !== "meta" || !/(?:property|name)\s*=\s*["'](?:og|twitter):title["']/i.test(e.attrs)) continue;
    const m = /(\scontent\s*=\s*)(["'])([\s\S]*?)\2/i.exec(e.attrs);
    if (!m) continue;
    const base = e.open - 1 - e.attrs.length + m.index + m[1].length + 1;
    const next = from && pattern(from).test(m[3]) ? m[3].replace(pattern(from), () => forAttr(to, m[2])) : all && tab && same(m[3], tab) ? forAttr(to, m[2]) : m[3];
    if (next !== m[3]) changes.push({ start: base, end: base + m[3].length, text: next });
  }
  return changes;
}

// The title in every place people see it -> { html, places } or null when it isn't clear where it is.
export function setTitle(html, to, { from = "" } = {}) {
  const page = readPage(html);
  const words = plain(to);
  if (!words) return null;
  const el = shownTitle(page);
  // A page made by its script: <h1>...</h1> written inside the code, once.
  if (!el) return titleInScript(page, words, from);
  const old = wordsOf(page, el);
  if (from && !same(old, from)) return null;
  const changes = rewordAll(page, el, words);
  if (!changes) return null;
  // The same title again elsewhere (the name in the top bar, a second screen of the game)
  const seen = [el];
  for (const e of page.els) {
    if (RAW.has(e.tag) || e === el || seen.some((s) => (s.start <= e.start && s.end >= e.end) || (e.start <= s.start && e.end >= s.end))) continue;
    const list = textsOf(page, e);
    if (list.length === 1 && list[0].el === e && same(wordsOf(page, e), old)) {
      changes.push(reword(page.src, list[0], words));
      seen.push(e);
    }
  }
  const drawn = inScripts(page, old).filter((s) => s.shown);
  changes.push(...drawn.map((s) => ({ start: s.start, end: s.end, text: quoted(words, s.quote) })));
  const tab = tabChanges(page, old, words, { all: true });
  changes.push(...tab);
  const out = splice(page.src, changes);
  // It has to be there now, exactly as asked.
  const after = readPage(out), now = shownTitle(after);
  if (!now || !same(wordsOf(after, now), words)) return null;
  return { html: out, places: [HEADS.has(el.tag) ? "heading" : "title", ...(seen.length > 1 || drawn.length ? ["again"] : []), ...(page.title && tab.length ? ["tab"] : [])] };
}
function titleInScript(page, words, from) {
  if (/['"`\\{}$<>]/.test(words)) return null;
  const found = [];
  for (const s of page.scripts) {
    const code = page.src.slice(s.open, s.close), re = /<h1\b([^>]*)>([^<>{}$'"`+=;()]*)<\/h1>/gi;
    let m;
    // (only plain words: <h1>' + name + '</h1> is put together by the code)
    while ((m = re.exec(code))) if (m[2].trim() && !/\$\{|['"`]\s*\+|\+\s*['"`]/.test(m[1]) && !NOT_A_TITLE.test(m[2].trim())) found.push({ start: s.open + m.index + m[0].length - "</h1>".length - m[2].length, text: m[2] });
  }
  const tab = page.title ? mainPart(page.src.slice(page.title.open, page.title.close)) : "";
  const one = found.length === 1 ? found[0] : found.filter((f) => tab && same(f.text, tab)).length === 1 ? found.find((f) => same(f.text, tab)) : null;
  // Drawn on the game's canvas instead: the tab's words, put on the screen by the script
  const drawn = tab ? inScripts(page, tab).filter((s) => s.shown) : [];
  if (!one && !drawn.length) return null;
  const old = one ? plain(one.text) : tab;
  if (from && !same(old, from)) return null;
  const changes = [
    ...(one ? [{ start: one.start, end: one.start + one.text.length, text: /^\s*/.exec(one.text)[0] + words + /\s*$/.exec(one.text)[0] }] : []),
    ...inScripts(page, old).filter((s) => s.shown).map((s) => ({ start: s.start, end: s.end, text: quoted(words, s.quote) })),
    ...tabChanges(page, old, words, { all: true }),
  ];
  return { html: splice(page.src, changes), places: ["title", ...(page.title ? ["tab"] : [])] };
}

// "Change 'these words' to 'those words'": everywhere people see them -> { html, places, times } or null.
export function swapWords(html, from, to, { kind = "" } = {}) {
  const page = readPage(html);
  if (!plain(from) || !plain(to)) return null;
  // The code itself uses these words (to find a button, open a tab...): changing only what's shown could break it.
  const code = inScripts(page, plain(from));
  if (code.some((s) => !s.shown)) return null;
  const only = kind === "button" ? new Set(["button", "a"]) : kind === "heading" ? HEADS : null;
  let list = page.texts.filter((t) => pattern(from).test(page.src.slice(t.start, t.end)));
  if (only && list.some((t) => within(t.el, only))) list = list.filter((t) => within(t.el, only));
  const changes = list.map((t) => ({ start: t.start, end: t.end, text: page.src.slice(t.start, t.end).replace(pattern(from), () => forHtml(plain(to))) }));
  let times = list.length;
  // Words in more than one piece: <h1>Exploring <span>Space</span></h1>
  if (!times) {
    const els = page.els.filter((e) => !RAW.has(e.tag) && same(wordsOf(page, e), from));
    const inner = els.filter((e) => !els.some((o) => o !== e && o.start >= e.open && o.end <= e.close));
    for (const e of inner) {
      const c = rewordAll(page, e, plain(to));
      if (!c) return null;
      changes.push(...c);
      times++;
    }
  }
  // The hint in an empty box, and the words on a form's button
  for (const e of page.els) {
    if (e.tag !== "input" && e.tag !== "textarea") continue;
    const re = /(\s(placeholder|value)\s*=\s*)(["'])([\s\S]*?)\3/gi;
    let m;
    while ((m = re.exec(e.attrs))) {
      if (!pattern(from, { whole: true }).test(m[4])) continue;
      if (m[2].toLowerCase() === "value" && !/\stype\s*=\s*["']?(?:submit|button|reset)/i.test(e.attrs)) continue;
      const base = e.open - 1 - e.attrs.length + m.index + m[1].length + 1;
      changes.push({ start: base, end: base + m[4].length, text: forAttr(plain(to), m[3]) });
      times++;
    }
  }
  changes.push(...code.map((s) => ({ start: s.start, end: s.end, text: quoted(plain(to), s.quote) })));
  times += code.length;
  if (!times || times > 40) return null;
  const tab = tabChanges(page, plain(from), plain(to));
  changes.push(...tab);
  return { html: splice(page.src, changes), places: ["words", ...(tab.length ? ["tab"] : [])], times };
}

// ---- reading the request ----

const QUOTES = { '"': '"', "'": "'", "\u201C": "\u201D", "\u2018": "\u2019", "\u00AB": "\u00BB", "\u201D": "\u201D", "\u2019": "\u2019", "`": "`" };
const LEAD = /^(?:(?:hey|hi|hello|ok|okay|now|so|then|also|please|pls|plz|can you|could you|would you|will you|i want you to|i need you to|i'd like you to|i would like you to|just|only|simply)[\s,]+)+/i;
const TAILS = [
  /[\s,.;!]*(?:\b(?:and|but)\b\s*)?(?:\bplease\b\s*)?\b(?:don'?t|don\u2019t|do not|dont)\s+(?:change|touch|edit|modify|alter|move|break|mess up|mess with)\s+(?:anything|any thing|nothing|the rest|any ?other \w+|other \w+)(?:\s+else)?(?:\s+(?:on|in|about|of)\s+(?:the|my|this)\s+\w+)?[\s.!]*$/i,
  /[\s,.;!]*(?:\b(?:and|but)\b\s*)?\b(?:change|touch|edit|modify|alter)\s+nothing\s+else(?:\s+(?:on|in|about)\s+(?:the|my|this)\s+\w+)?[\s.!]*$/i,
  /[\s,.;!]*(?:\b(?:and|but)\b\s*)?\bnothing\s+else(?:\s+(?:should\s+)?changes?)?[\s.!]*$/i,
  /[\s,.;!]*(?:\b(?:and|but)\b\s*)?\b(?:keep|leave)\s+(?:everything|all|the rest)(?:\s+else)?(?:\s+of\s+(?:the|my|this)\s+\w+)?(?:\s+(?:exactly\s+)?(?:the same|as (?:it )?is|as it was|unchanged|untouched|alone|like it is|how it is))?[\s.!]*$/i,
  /[\s,.;]+(?:please|pls|thanks|thank you|only|only that|just that)[\s.!]*$/i,
];
const VERB = "(?:change|set|update|edit|switch|rename|make|replace|turn|fix|correct|swap)";
const TITLE = "(?:(?:main|big|top|page(?:'s)?|web ?site(?:'s)?|site(?:'s)?|web ?page(?:'s)?|game(?:'s)?|home ?page|hero|visible|first|large|front|start screen)\\s+)*(?:title|heading|headline|h1)(?:\\s+(?:text|words?))?(?:\\s+(?:of|on|for|in|at)\\s+(?:the|my|this|our)\\s+(?:top of (?:the|my|this)\\s+)?(?:page|site|web ?site|web ?page|game|home ?page|start ?screen|screen))?";
const TITLE_TO = new RegExp(`^${VERB}\\s+(?:(?:the|my|this|our|its|it's)\\s+)?${TITLE}\\s+(?:to|into|with|as|say|read|be)\\s+(?:(?:say|says|read|reads|be)\\s+)?([\\s\\S]+)$`, "i");
const TITLE_SHOULD = new RegExp(`^(?:(?:the|my|this|our)\\s+)?${TITLE}\\s+(?:should|must|needs to|has to)\\s+(?:be|say|read)\\s+([\\s\\S]+)$`, "i");
const TITLE_WORD = new RegExp(`^(?:(?:the|my|this|our)\\s+)?${TITLE}$`, "i");
// What can stand in front of the old words: "the button 'Order now'". Not "the colour of 'Order now'".
const THING = /^(?:(?:the|my|this|our|every|all|both)\s+)?(?:(?:old|first|big|small|main|top)\s+)?(text|words?|phrase|sentence|title|heading|headline|sub-?heading|sub-?title|buttons?|links?|labels?|paragraph|tagline|slogan|name|line|message|menu item|tab|caption|placeholder|price|date|time|address|phone number|email)?(?:\s+(?:that says|saying|which says|called|text|words?|label))?(?:\s*from)?$/i;

const SMALL = new Set("a an and as at by de del for from in is it la le el los las no nor of off on or our per so the to up via vs with y & + -".split(" "));
// Words about how something looks, not new words for it: "change the title to Red", "to Comic Sans", "to Spanish".
const LOOKS = new Set("red blue green yellow orange purple pink black white gray grey gold golden silver brown teal cyan magenta violet indigo navy maroon beige turquoise lime dark light bright neon rainbow bold italic italics underline underlined uppercase lowercase caps capitals capital bigger smaller larger huge tiny big small large medium center centered centre centred left right top bottom middle arial helvetica georgia verdana roboto poppins inter montserrat lato oswald comic sans serif times new roman courier impact spanish french german english italian portuguese chinese japanese korean hindi telugu arabic russian latin 3d animated glowing invisible visible hidden nothing empty blank none something anything".split(" "));

// The new words in a request: in quotes, or written Like This. null when it could be anything else ("something fun").
export function newWords(v) {
  const s = String(v || "").trim();
  const q = QUOTES[s[0]];
  if (q) {
    const m = s.replace(/[\s.!]*$/, "");
    const end = m[m.length - 1] === q || (q !== "'" && m[m.length - 1] === s[0]) ? m.slice(1, -1) : "";
    const w = plain(end);
    return w && w.length <= 160 && !(q !== "'" && w.includes(q)) ? w : null;
  }
  const w = plain(s.replace(/\.+$/, ""));
  if (!w || w.length > 80 || /["\u201C\u201D<>{}\n]/.test(w)) return null;
  const words = w.split(" ");
  if (words.length > 12) return null;
  // two requests in one ("... and make it blue"): the AI's job
  if (/[,;.!?]\s+(?:and|but|also|then|so|make|change|add|put|keep|use|with|while|because|please)\b/.test(w) || /\b(?:and|but|then|also)\s+(?:also\s+)?(?:make|change|add|remove|delete|put|set|use|turn|move|give|fix|rename|update|replace|keep|center|align|color|colour|hide|show|it|its|my|every|all)\b/.test(w)) return null;
  const big = (x) => !/^\p{Ll}/u.test(x.replace(/^[^\p{L}\p{N}]+/u, ""));
  if (!words.every((x, i) => big(x) || (i > 0 && SMALL.has(x.toLowerCase())))) return null;
  if (words.every((x) => LOOKS.has(x.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "")) || SMALL.has(x.toLowerCase()) || /^\d+(?:px|pt|em|rem|%)?$/i.test(x))) return null;
  return w;
}

// "Change nothing else" and its like: what's asked is only what's in front of it.
export function withoutTail(text) {
  let t = String(text || "").replace(/\s+/g, " ").trim();
  for (let again = true; again; ) {
    again = false;
    for (const re of TAILS) {
      const next = t.replace(re, "");
      if (next !== t && next.trim()) {
        t = next.trim();
        again = true;
      }
    }
  }
  return t;
}

// -> { kind: "title", to, from? } | { kind: "swap", from, to, thing } | null (the AI does it)
export function readSmallEdit(text) {
  if (/\n\s*\S/.test(String(text || "").trim()) || String(text || "").length > 400) return null;
  let t = withoutTail(text).replace(LEAD, "").trim();
  if (/^["'\u201C\u2018]/.test(t)) return null;
  t = t.replace(/\?+$/, "").trim();
  // "from 'A' to 'B'" and "'A' to 'B'": both in quotes
  const q = /^([a-z][a-z0-9' -]{0,60}?)\s*(["'\u201C\u2018\u00AB])([\s\S]+?)(["'\u201D\u2019\u00BB])\s+(?:so (?:that )?it says|to|into|with|for|by|->|\u2192)\s+(?:(?:say|read|be)\s+)?((?:["'\u201C\u2018\u00AB])[\s\S]+)$/i.exec(t);
  if (q && QUOTES[q[2]] === q[4]) {
    const head = new RegExp(`^${VERB}(?:\\s+([\\s\\S]*))?$`, "i").exec(q[1].trim());
    const thing = head && THING.exec((head[1] || "").trim());
    const to = newWords(q[5]);
    if (head && to && ((head[1] || "").trim() === "" || thing)) return { kind: "swap", from: plain(q[3]), to, thing: thingOf(thing && thing[1]) };
    if (head && to && TITLE_WORD.test((head[1] || "").replace(/\s*from$/i, "").trim())) return { kind: "title", from: plain(q[3]), to };
    return null;
  }
  const m = TITLE_TO.exec(t) || TITLE_SHOULD.exec(t);
  if (m) {
    const to = newWords(m[1]);
    return to ? { kind: "title", to } : null;
  }
  // Without quotes: "change Our Menu to What We Bake". Only when the first words are on the page (see smallEdit).
  const s = new RegExp(`^(?:change|replace|swap|rename|update)\\s+(?:the\\s+(?:words?|text|phrase)\\s+)?([\\s\\S]+)$`, "i").exec(t);
  if (s) {
    const tries = [];
    const re = /\s(?:to|with|into)\s/g;
    let c;
    while ((c = re.exec(s[1]))) {
      const from = plain(s[1].slice(0, c.index)).replace(/^["'\u201C\u2018]|["'\u201D\u2019]$/g, ""), to = newWords(s[1].slice(c.index + c[0].length));
      if (to && from.length > 1) tries.push({ from, to });
    }
    if (tries.length) return { kind: "maybe", tries: tries.reverse() };
  }
  return null;
}
const thingOf = (w) => (/^button|^link/i.test(w || "") ? "button" : /^(?:title|heading|headline|sub)/i.test(w || "") ? "heading" : "");

const placesText = (r, what) =>
  [
    r.places.includes("heading") ? "- Changed the big heading on the page" : r.places.includes("title") ? `- Changed the title on the ${what === "game" ? "game's" : "page's"} screen` : "",
    r.places.includes("again") ? "- Changed it in the other places that showed the same title" : "",
    r.places.includes("words") ? `- Changed the words in ${r.times === 1 ? "the one place" : `all ${r.times} places`} where they show` : "",
    r.places.includes("tab") ? "- Changed the name on the browser tab to match" : "",
    "- Left everything else exactly as it was",
  ].filter(Boolean).join("\n");

// The whole thing: the page and what was asked -> { html, note } or null when it's a job for the AI.
export function smallEdit(html, text, { what = "website" } = {}) {
  const page = String(html || "");
  if (!page) return null;
  const ask = readSmallEdit(text);
  if (!ask) return null;
  let r = null, to = ask.to;
  if (ask.kind === "title") r = setTitle(page, ask.to, { from: ask.from || "" });
  if (ask.kind === "swap") r = swapWords(page, ask.from, ask.to, { kind: ask.thing });
  if (ask.kind === "maybe") {
    // No quotes: only when the old words are the whole of something on the page, so it can't be read another way
    const p = readPage(page);
    const hit = ask.tries.find((x) => p.els.some((e) => !RAW.has(e.tag) && !["html", "body"].includes(e.tag) && same(wordsOf(p, e), x.from)));
    if (hit) r = swapWords(page, hit.from, hit.to), (to = hit.to);
  }
  // (never a page whose script ran before and can't any more)
  if (!r || r.html === page || (brokenScript(r.html) && !brokenScript(page))) return null;
  const said = ask.kind === "title" ? `Done. The title is now "${to}".` : `Done. It says "${to}" now.`;
  return { html: r.html, note: `${said}\n\nWhat I did:\n${placesText(r, what)}` };
}

// After the AI's own edit of a title: the words people see have to change, not only the name on the tab.
// -> the page with the visible title changed too, or null when there's nothing to fix.
export function titleFix(before, after, text) {
  if (!/\b(?:title|heading|headline|name|rename)\b/i.test(text || "") || before === after) return null;
  const a = readPage(before), b = readPage(after);
  const was = mainPart(tabWords(a)), now = mainPart(tabWords(b));
  if (!now || same(was, now) || !pattern(now).test(plain(text))) return null;
  const el = shownTitle(a);
  const seen = el ? wordsOf(a, el) : "";
  // it already says the new words somewhere people can see
  if (b.texts.some((t) => !t.el?.hidden && pattern(now).test(after.slice(t.start, t.end)))) return null;
  if (!seen || !b.els.some((e) => HEADS.has(e.tag) && same(wordsOf(b, e), seen))) return null;
  // the heading that kept the old words
  const old = b.els.find((e) => HEADS.has(e.tag) && same(wordsOf(b, e), seen));
  const changes = rewordAll(b, old, now);
  return changes ? splice(after, changes) : null;
}
