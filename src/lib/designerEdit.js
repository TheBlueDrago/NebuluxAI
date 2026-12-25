// A change to a website or game that's already there (Website and Game Designers): puts the AI's answer into the page
// and checks it before it's shown. Small edits change exactly what was asked, where people can see it, and never
// rebuild the page or break its code (owner 2026-12-25).
import { applyEdits, hasEditBlocks } from "./htmlEdits.js";
import { splitBuildReply, editReplyNote } from "./buildReply.js";
import { titleFix } from "./exactEdit.js";
import { brokenScript } from "./scriptCheck.js";

// "Start over", "make me a website for my shop": a new page is what's asked for, so no edit blocks.
const PART = "(?!\\s+(?:section|page|part|tab|area|button|link|menu|form|card|banner|pop-?up|block|feature|mode|level|screen|name|title))";
const REBUILD = new RegExp(
  "\\bstart(?:ing)?\\s+(?:all\\s+)?over\\b|\\bstart\\s+again\\b|\\bfrom\\s+scratch\\b|" +
    `\\b(?:rebuild|remake|recreate|redo|re-?design)\\s+(?:(?:the|this|my|it|a)\\s+)?(?:(?:whole|entire|complete)\\s+)?(?:web ?site|site|web ?page|page|game|it|everything|all)\\b${PART}|` +
    `\\b(?:completely|totally|whole|entirely|brand)[ -]+(?:new|different)\\s+(?:web ?site|site|web ?page|page|game|idea|one)\\b${PART}|` +
    `\\b(?:new|different|another)\\s+(?:web ?site|site|web ?page|game)\\b${PART}|` +
    `\\b(?:build|make|create|generate|design)\\s+(?:me\\s+)?(?:a|an|another)\\s+(?:[\\w'&,-]+\\s+){0,8}?(?:web ?site|web ?page|landing page|game|portfolio|online shop|online store)\\b${PART}`,
  "i"
);
export const wantsRebuild = (text) => REBUILD.test(String(text || "").slice(0, 600));

// About the whole page ("make it more modern", "translate it"): many parts change, and a whole new version is fine.
const BIG = /\b(?:whole|entire|everything|everywhere|overhaul|re-?design|modern|polish(?:ed)?|professional|better|improve|beautiful|nicer|prettier|theme|dark mode|light mode|translate|language|responsive|on phones|mobile|faster|animations?|3d|2d|multiplayer|all (?:of )?(?:the|my)?\s*(?:pages|sections|texts?|words|images|pictures|colou?rs|buttons|levels))\b/i;
const NOTHING_ELSE = /\bnothing else\b|\b(?:don'?t|don\u2019t|do not)\s+(?:change|touch|edit)\b|\b(?:keep|leave)\s+(?:everything|the rest|all)\b|^(?:just|only)\b/i;
export const isSmall = (text) => {
  const t = String(text || "").trim();
  return !wantsRebuild(t) && (NOTHING_ELSE.test(t) || (t.length <= 220 && !BIG.test(t)));
};
const wantsEvery = (text) => /\b(?:all|every|each|everywhere)\b/i.test(text || "");

// How much of the old page is still in the new one (1 = all of it), piece by piece.
export function keptShare(before, after) {
  const pieces = (h) => String(h || "").split(/\n|(?=<)/).map((l) => l.trim()).filter(Boolean);
  const have = new Map();
  for (const l of pieces(after)) have.set(l, (have.get(l) || 0) + 1);
  const old = pieces(before);
  let kept = 0;
  for (const l of old) {
    const n = have.get(l) || 0;
    if (n) {
      kept++;
      have.set(l, n - 1);
    }
  }
  return old.length ? kept / old.length : 0;
}

const list = (failed) => failed.map((f, i) => `${i + 1}. ${f.times > 1 ? `(this is in the page ${f.times} times: add the lines around the one you mean)` : "(this isn't in the page like that)"}\n${f.find}`).join("\n\n");
export const againNote = (failed, what) =>
  `Some of your edit blocks couldn't be placed, so those changes aren't in the ${what} yet. The current HTML above already has the other ones. ` +
  "For each one below, write a new edit block. Its FIND text has to be copied exactly from the current HTML above and be in it only once. Output only those edit blocks, no explanation.\n\n" + list(failed);
export const onlyNote = (what) =>
  `You wrote the whole ${what} again, but only a small change was asked for, so it wasn't used. Output ONLY edit blocks (<<<FIND … === … >>>) for exactly what was asked. Everything else has to stay the way it is. No explanation.`;
export const brokeNote = (error, what) =>
  `After your edits the ${what}'s script can't run: ${error}. The current HTML above has your edits in it. Find the mistake and fix it with edit blocks, and change nothing else. Output only the edit blocks, no explanation.`;

// before: the page as it was. reply: the AI's answer. text: what was asked. what: "website" or "game".
// ask(note, page): asks the AI once more about `page` -> its answer, "" when that failed, null when stopped.
// -> { html, note, left } (left: how many changes couldn't be placed), { note } when it only talked, or null (stopped).
export async function finishEdit({ before, reply, text, what = "website", ask }) {
  const every = wantsEvery(text);
  let html = before, note = "", left = 0;
  const place = async (answer) => {
    const r = applyEdits(html, answer, { every });
    html = r.html;
    left = r.failed.length;
    if (!left) return true;
    const again = await ask(againNote(r.failed, what), html);
    if (again === null) return false;
    if (hasEditBlocks(again)) {
      const r2 = applyEdits(html, again, { every, first: true });
      html = r2.html;
      left = r2.failed.length;
    }
    return true;
  };

  if (hasEditBlocks(reply)) {
    note = editReplyNote(reply);
    if (!(await place(reply))) return null;
  } else {
    const whole = splitBuildReply(reply);
    if (!whole.html) return { note: whole.note };
    note = whole.note;
    if (isSmall(text) && keptShare(before, whole.html) < 0.97) {
      const again = await ask(onlyNote(what), before);
      if (again === null) return null;
      if (hasEditBlocks(again)) {
        if (!(await place(again))) return null;
      } else if (keptShare(before, whole.html) >= 0.85) html = whole.html;
      else return { note: `The AI tried to rebuild the whole ${what} for this small change, so I kept your ${what} as it was. Please ask again, and say which words or which part to change.` };
    } else html = whole.html;
  }

  // "Change the title": the words people see, not only the name on the browser tab
  html = titleFix(before, html, text) || html;

  // The code ran before and can't any more: one try to put it right, else the old version stays.
  if (html !== before && !brokenScript(before)) {
    const error = brokenScript(html);
    if (error) {
      const again = await ask(brokeNote(error, what), html);
      if (again === null) return null;
      const fixed = hasEditBlocks(again) ? applyEdits(html, again, { every, first: true }).html : splitBuildReply(again).html || html;
      if (brokenScript(fixed)) return { note: `That change broke the ${what}'s code, so I kept your ${what} as it was. Please try again, or ask for it in smaller steps.` };
      html = fixed;
    }
  }
  if (html === before) return { note: left ? "" : note, left };
  return { html, note, left };
}
