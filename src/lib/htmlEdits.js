// Edit-block protocol: for a site or game that already exists the AI returns only the changed parts. That's far
// faster than writing the whole document again, and everything it doesn't mention stays exactly as it was.

export const editNote = (what = "website") => `EDIT MODE: the ${what} already exists (see "Current ${what} HTML"). Do NOT output the whole document.
Instead output one or more edit blocks, each replacing an exact snippet of the current HTML:
<<<FIND
(exact text copied verbatim from the current HTML — in it only ONCE, 1-15 lines)
===
(the replacement text)
>>>
CHANGE ONLY WHAT WAS ASKED. Everything the person didn't mention stays exactly as it is: the layout, colors, fonts, pictures, wording, order, names, ids and scripts. No extra improvements, no clean-ups, no new parts. A small request needs one or two small blocks.
TITLE, HEADING, HEADLINE or NAME means the words people SEE (the big heading, usually the <h1>${what === "game" ? ", or the title drawn on the start screen" : ""}), never only the hidden <title> tag. Change the words people see, and the <title> tag too when it says the same.
A FIND text has to be in the page only once. When the same words are in it more than once (in the <title> tag and in the <h1>, for example), copy the whole tag, like <h1 class="hero">Old words</h1>, and write a block for each place that has to change.
To add new content, FIND a nearby anchor (e.g. a closing tag) and include it again in the replacement plus the new content. To remove something, leave the replacement empty. Copy FIND text exactly (whitespace included). Do not wrap the edit blocks in markdown fences, and keep your explanation outside them (intro before the first block, "What I did:" summary after the last). Make as many edits as the request needs; large multi-section changes are fine.`;
export const EDIT_NOTE = editNote("website");

// (An empty replacement has no line of its own: "===" and then ">>>".)
const BLOCK = "<<<[ \\t]*FIND[ \\t]*\\r?\\n((?:(?!<<<[ \\t]*FIND|\\n>>>)[\\s\\S])*?)\\r?\\n===[ \\t]*\\r?\\n(?:([\\s\\S]*?)\\r?\\n)??>>>";
const blocks = (text) => [...String(text || "").matchAll(new RegExp(BLOCK, "g"))].map((m) => ({ find: m[1], replace: m[2] ?? "" }));
export const hasEditBlocks = (text) => new RegExp(BLOCK).test(text || "");
export const withoutEditBlocks = (text) => String(text || "").replace(new RegExp(BLOCK, "g"), "");

const timesIn = (html, find) => html.split(find).length - 1;
const loosely = (find) => new RegExp(find.trim().split(/\s+/).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\s+"), "g");
const HEAD_END = /<\/head\s*>/i;

// Puts the AI's edit blocks into the page. Returns { html, failed }: failed lists the ones that couldn't be placed
// for sure, as { find, times } (times: how often that text is in the page; 0 = not at all).
// A text that's in the page more than once isn't guessed at: replacing the first one changed the hidden <title> tag
// instead of the heading people see (owner 2026-12-25). Same words in the <head> and once on the page: both change.
// every: the request is about all of them. first: take the first one on the page after all (the second try).
export function applyEdits(html, text, { every = false, first = false } = {}) {
  let out = String(html || "");
  const failed = [];
  for (const { find, replace } of blocks(text)) {
    if (!find.trim()) {
      failed.push({ find, times: 0 });
      continue;
    }
    // exactly, then without the line breaks around it, then with any spacing between the words
    let want = [find, find.trim()].find((f) => out.includes(f)), times = want ? timesIn(out, want) : 0;
    if (!want) {
      const hits = [...new Set(out.match(loosely(find)) || [])];
      times = (out.match(loosely(find)) || []).length;
      if (hits.length === 1) want = hits[0];
      else if (hits.length > 1) {
        failed.push({ find, times });
        continue;
      }
    }
    if (!want) {
      failed.push({ find, times: 0 });
      continue;
    }
    const put = want === find ? replace : replace.trim();
    if (times === 1) {
      out = out.replace(want, () => put);
      continue;
    }
    const head = HEAD_END.exec(out), body = head ? head.index : 0;
    const onPage = timesIn(out.slice(body), want);
    if (every || (onPage === 1 && !/[<>{}]/.test(want))) out = out.split(want).join(put);
    else if (first) {
      const at = out.indexOf(want, onPage ? body : 0);
      out = out.slice(0, at) + put + out.slice(at + want.length);
    } else failed.push({ find, times });
  }
  return { html: out, failed };
}
