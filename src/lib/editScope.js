// What a change to a website or game really changed, piece by piece, so anything that wasn't asked for can be put back
// (owner 2026-12-25: "if you ask the ai to change this tiny part in a game or website, it changes the whole website or
// changes something different than you asked").
import { readPage } from "./exactEdit.js";

// The page in small pieces: a tag, a line, one CSS or script statement. Joined together they're the page again.
export const piecesOf = (html) => String(html || "").match(/<(?=[a-z!/])[^<>\n]*>?|[^<\n;{}]*[\n;{}]|[^<\n;{}]+|</gi) || [];

// The pieces that differ between two versions (Myers' diff), or null when there are more than `max`: that's another page.
function diff(a, b, max) {
  let lo = 0, aEnd = a.length, bEnd = b.length;
  while (lo < aEnd && lo < bEnd && a[lo] === b[lo]) lo++;
  while (aEnd > lo && bEnd > lo && a[aEnd - 1] === b[bEnd - 1]) aEnd--, bEnd--;
  const n = aEnd - lo, m = bEnd - lo;
  if (!n && !m) return [];
  if (!n || !m) return [{ a0: lo, a1: aEnd, b0: lo, b1: bEnd }];
  const trace = [];
  let v = new Map([[1, 0]]), found = -1;
  for (let d = 0; d <= Math.min(max, n + m) && found < 0; d++) {
    trace.push(new Map(v));
    for (let k = -d; k <= d; k += 2) {
      let x = k === -d || (k !== d && (v.get(k - 1) ?? -1) < (v.get(k + 1) ?? -1)) ? v.get(k + 1) ?? 0 : (v.get(k - 1) ?? 0) + 1;
      let y = x - k;
      while (x < n && y < m && a[lo + x] === b[lo + y]) x++, y++;
      v.set(k, x);
      if (x >= n && y >= m) {
        found = d;
        break;
      }
    }
  }
  if (found < 0) return null;
  // back from the end: which pieces went and which came
  const same = [];
  let x = n, y = m;
  for (let d = found; d >= 0; d--) {
    const w = trace[d], k = x - y;
    const pk = k === -d || (k !== d && (w.get(k - 1) ?? -1) < (w.get(k + 1) ?? -1)) ? k + 1 : k - 1;
    const px = d ? w.get(pk) ?? 0 : 0, py = d ? px - pk : 0;
    while (x > px && y > py) same.push([--x, --y]);
    if (d) (x = px), (y = py);
  }
  same.reverse();
  const out = [];
  let i = 0, j = 0;
  for (const [sx, sy] of [...same, [n, m]]) {
    if (sx > i || sy > j) out.push({ a0: lo + i, a1: lo + sx, b0: lo + j, b1: lo + sy });
    i = sx + 1;
    j = sy + 1;
  }
  return out;
}

const startsOf = (pieces) => {
  const at = [0];
  for (const p of pieces) at.push(at[at.length - 1] + p.length);
  return at;
};
const short = (s, n = 260) => {
  const t = String(s).replace(/\s+/g, " ").trim();
  return t.length > n ? t.slice(0, n) + "..." : t;
};

// Where a place in the page is, in a few words for the one who checks: "in .hero { }", "in <button> Order now".
function whereIs(page, at) {
  const el = [...page.els].reverse().find((e) => e.start <= at && e.end > at && !["html", "body"].includes(e.tag)) || null;
  if (!el) return "on the page";
  if (el.tag === "style") {
    const css = page.src.slice(el.open, at), open = css.lastIndexOf("{"), shut = css.lastIndexOf("}");
    const name = open > shut ? css.slice(Math.max(css.lastIndexOf("}", open), css.lastIndexOf(";", open), css.lastIndexOf("{", open - 1), css.lastIndexOf("/", open)) + 1, open) : "";
    return name.trim() ? `in the style of ${short(name, 80)}` : "in the page's styles";
  }
  if (el.tag === "script") {
    const names = [...page.src.slice(el.open, at).matchAll(/\b(?:function\s+([\w$]+)|(?:const|let|var|class)\s+([\w$]+)|([\w$]+)\s*\([^)]*\)\s*\{)/g)].map((m) => m[1] || m[2] || m[3]).filter((n) => !/^(?:if|for|while|switch|catch|return)$/.test(n || ""));
    return names.length ? `in the script, near ${names[names.length - 1]}` : "in the script";
  }
  const words = short(page.src.slice(el.open, el.close).replace(/<[^>]*>/g, " "), 50);
  return `in <${el.tag}>${words ? ` "${words}"` : ""}`;
}

// -> [{ was, now, where, words }] with what each change took away and put in, or null: it's another page now.
// (words: it changed words people can read on the page.)
export function changesBetween(before, after, { max = 900 } = {}) {
  const a = piecesOf(before), b = piecesOf(after);
  const list = diff(a, b, max);
  if (!list) return null;
  const at = startsOf(a), bt = startsOf(b), old = readPage(before), next = readPage(after);
  const shown = (page, from, to) =>
    page.texts.filter((t) => t.end > from && t.start < to && !(t.el && t.el.hidden)).map((t) => page.src.slice(Math.max(from, t.start), Math.min(to, t.end))).join(" ").replace(/\s+/g, " ").trim();
  const out = [];
  for (const c of list) {
    const was = a.slice(c.a0, c.a1).join(""), now = b.slice(c.b0, c.b1).join("");
    out.push({ ...c, was, now, at: bt[c.b0] + (now.trim() ? /^\s*/.exec(now)[0].length : 0), blank: was.replace(/\s+/g, "") === now.replace(/\s+/g, ""), where: whereIs(was.trim() ? old : next, was.trim() ? at[c.a0] + /^\s*/.exec(was)[0].length : bt[c.b0] + /^\s*/.exec(now)[0].length), words: shown(old, at[c.a0], at[c.a1]) !== shown(next, bt[c.b0], bt[c.b1]) });
  }
  return out;
}

// For the preview after a change: the same page with the changed parts marked (data-nx-changed, only in the preview, never
// in the page that's kept) and the style rules that changed, so it can show them. null: nothing to point at.
export function changedMarks(before, after) {
  if (!before || !after || before === after) return null;
  const list = (changesBetween(before, after) || []).filter((c) => !c.blank);
  if (!list.length || list.length > 40) return null;
  const page = readPage(after), els = new Set(), show = new Set();
  for (const c of list) {
    const el = [...page.els].reverse().find((e) => e.start <= c.at && e.end > c.at);
    if (!el || ["html", "head", "body", "title", "meta", "link", "script"].includes(el.tag) || el.svg) continue;
    if (el.tag !== "style") {
      els.add(el);
      continue;
    }
    const css = after.slice(el.open, c.at), open = css.lastIndexOf("{"), from = open > css.lastIndexOf("}") ? open : css.length;
    const name = after.slice(el.open, el.open + (from === css.length ? css.length + Math.max(0, after.slice(c.at, el.close).indexOf("{")) : from)).split(/[{};]|\*\//).pop().trim();
    // (the plain rule: ".btn:hover" shows the button)
    const plainName = name.replace(/::?(?:hover|focus(?:-visible|-within)?|active|before|after|visited|placeholder)\b/g, "").trim();
    if (plainName && !/^@|^(?::root|html|body|\*|from|to|\d+%)/.test(plainName)) show.add(plainName.slice(0, 200));
  }
  if (!els.size && !show.size) return null;
  let html = after;
  for (const e of [...els].slice(0, 8).sort((x, y) => y.start - x.start)) {
    const at = e.start + 1 + e.tag.length;
    html = html.slice(0, at) + " data-nx-changed" + html.slice(at);
  }
  return { html, show: [...show].slice(0, 6) };
}

// The new page with some of its changes put back to how they were (drop: a Set of places in the list).
export function putBack(before, after, changes, drop) {
  const a = piecesOf(before), b = piecesOf(after);
  let out = "", i = 0;
  changes.forEach((c, n) => {
    out += a.slice(i, c.a0).join("") + (drop.has(n) ? a.slice(c.a0, c.a1) : b.slice(c.b0, c.b1)).join("");
    i = c.a1;
  });
  return out + a.slice(i).join("");
}

// A request about how something looks (its color, size, place): the words on the page have to stay the same.
const LOOK = /\b(?:colou?rs?|bigger|smaller|larger|size|font|bold|bolder|italics?|underlined?|cent(?:er|re)(?:ed)?|align(?:ed|ment)?|spacing|space|padding|margins?|gap|width|height|wider|narrower|taller|shorter|thicker|thinner|round(?:ed|er)?|corners?|borders?|shadows?|glow|gradient|background|transparent|opacity|darker|lighter|brighter|red|blue|green|yellow|orange|purple|pink|black|white|gr[ae]y|gold|teal|navy|move|left|right|higher|lower)\b/i;
const WORDS = /["\u201C\u201D\u2018`]|\b(?:say|says|saying|write|wording|typo|spelling|rename|name[ds]?|called|label|phrase|sentence|paragraph|translate|price|cost|phone|email|address|date|hours|number|emoji|icon|symbol|link|add|insert|new|another|remove|delete|hide|take (?:out|off|away)|get rid|replace|swap|put|include|show|display|list|image|picture|photo|logo|video|form|item|message|text to|title to|heading to|headline to|words? to|instead of|with an?|and)\b/i;
export const looksOnly = (text) => LOOK.test(text || "") && !WORDS.test(String(text || "").replace(/\btext (?:colou?r|size|align)/gi, ""));

export const reviewPrompt = (text, changes, what = "website") =>
  `Someone asked for one small change to their ${what}. This is exactly what they wrote:\n"""\n${short(text, 1500)}\n"""\n\nThese changes were made to its code:\n\n` +
  changes.map((c, i) => `${i + 1}. ${c.where}\n   before: ${short(c.was) || "(nothing)"}\n   after: ${short(c.now) || "(nothing, it was removed)"}`).join("\n") +
  "\n\nWhich of these changes did the person NOT ask for? A change is asked for when it does what they wrote, or when what they wrote can't work without it. " +
  "Changes to other parts, other words, other colors or sizes, clean-ups and improvements weren't asked for. If you aren't sure about one, count it as asked for.\n" +
  "Answer with one line and nothing else:\nEXTRA: the numbers of the changes nobody asked for, like 2, 5 (or none)";

// A number they wrote that's in the new code and wasn't in the old ("5 lives instead of 3": the 3 on the counter becomes
// a 5): that's what they asked for, whatever the check says.
const numbers = (s) => new Set(String(s).match(/\d+(?:\.\d+)?/g) || []);
export const saysNumber = (text, c) => {
  const was = numbers(c.was), now = numbers(c.now);
  return [...numbers(text)].some((n) => now.has(n) && !was.has(n)) && was.size > 0;
};

// -> a Set of places in the list, or null when the answer can't be read (then every change stays).
export function readReview(answer, count) {
  const t = String(answer || "").trim();
  const line = /EXTRA\s*:\s*\**\s*([^\n]*)/i.exec(t);
  const said = line ? line[1] : t;
  if (/^\W*(?:none|nothing|no extra|0)\b/i.test(said)) return new Set();
  if (!/^[\s\d,.and&#*()-]+$/i.test(said)) return null;
  const nums = (said.match(/\d+/g) || []).map(Number);
  return nums.length && nums.every((n) => n >= 1 && n <= count) ? new Set(nums.map((n) => n - 1)) : null;
}
