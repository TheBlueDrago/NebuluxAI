// A change to a website or game that's already there (Website and Game Designers): puts the AI's answer into the page
// and checks it before it's shown. Small edits change exactly what was asked, where people can see it, and never
// rebuild the page or break its code (owner 2026-12-25).
import { applyEdits, hasEditBlocks } from "./htmlEdits.js";
import { splitBuildReply, editReplyNote } from "./buildReply.js";
import { titleFix } from "./exactEdit.js";
import { brokenScript } from "./scriptCheck.js";
import { changesBetween, putBack, looksOnly, reviewPrompt, readReview, saysNumber } from "./editScope.js";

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
// "make the player faster", "make the header more modern": one part of it, so still a small change.
const WHOLE = /\b(?:whole|entire|everything|everywhere|overhaul|re-?design|translate|dark mode|light mode|theme|responsive|multiplayer|all (?:of )?(?:the|my)?\s*(?:pages|sections|texts?|words))\b/i;
const ONE_PART = /\b(?:the|my|this|that|each|its?)\s+(?:[\w'-]+\s+){0,3}?(?:title|heading|headline|buttons?|logo|footer|header|nav(?:bar)?|menu|image|picture|photo|cards?|form|links?|text|paragraph|prices?|icons?|player|character|enem(?:y|ies)|cars?|ball|ship|rockets?|rocks?|stars?|coins?|gun|bullets?|score|timer|lives|health|jump|speed|level \d+|boss|paddle|snake|bird|background)\b/i;
const isBig = (t) => BIG.test(t) && !(ONE_PART.test(t) && !WHOLE.test(t));
export const isSmall = (text) => {
  const t = String(text || "").trim();
  return !wantsRebuild(t) && (NOTHING_ELSE.test(t) || (t.length <= 220 && !isBig(t)));
};
// A longer message with a few things to change: what wasn't asked for is still put back, but there can be many changes.
const hasList = (text) => {
  const t = String(text || "").trim();
  return t.length > 220 && t.length <= 1500 && !wantsRebuild(t) && !isBig(t);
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
export const nothingNote = (what) =>
  `Your answer didn't change anything in the ${what}. Output an edit block (<<<FIND … === … >>>) that really makes the change: copy the FIND text exactly from the current HTML above, and make the replacement different from it. No explanation.`;
export const noChange = (what) => `That didn't change anything, so your ${what} is the same as before. Please ask again, and say which words or which part to change.`;
// Only talk ("You're welcome!", "Which button do you mean?"): there's nothing to change. An empty answer, or one that
// says it changed something without doing it, gets another try.
const CLAIMS = /\bwhat i did\b|\bdone\b|<<<|\bi(?:['\u2019]ll|['\u2019]ve| have| will)?\s+(?:now\s+|just\s+|also\s+)?(?:chang|updat|ma[dk]e|add|remov|set|mov|replac|fix|turn|adjust|increas|decreas|swap|renam|delet)/i;
const onlyTalk = (note) => !!String(note || "").trim() && (/\?\s*$/m.test(note) || !CLAIMS.test(note));
export const brokeNote = (error, what) =>
  `After your edits the ${what}'s script can't run: ${error}. The current HTML above has your edits in it. Find the mistake and fix it with edit blocks, and change nothing else. Output only the edit blocks, no explanation.`;

// Takes out what the AI changed on its own: with a small request, only the changes that were asked for stay.
// review(prompt): a short question to the AI -> its answer, "" when that failed, null when stopped.
// -> { html, out } (out: how many changes were put back), { much: true } when it's another page now, or null (stopped).
export async function onlyAsked({ before, html, text, what = "website", review }) {
  const small = isSmall(text);
  if (!small && !hasList(text)) return { html, out: 0 };
  let changes = changesBetween(before, html);
  if (!changes || changes.filter((c) => c.was.trim() && !c.blank).length > 60) return { html, out: 0, much: small };
  let page = html, out = 0;
  const drop = (set) => {
    const next = putBack(before, page, changes, set);
    // (what's left has to work without the parts that were taken out)
    if (brokenScript(next) && !brokenScript(page)) return;
    out += [...set].filter((i) => !changes[i].blank).length;
    page = next;
    changes = changesBetween(before, page) || [];
  };
  // Only spaces and line breaks: tidying up nobody asked for
  const blank = new Set(changes.map((c, i) => (c.blank ? i : -1)).filter((i) => i >= 0));
  if (blank.size) drop(blank);
  // "Make the button green": the words people read stay the same
  if (what === "website" && looksOnly(text)) {
    const words = new Set(changes.map((c, i) => (c.words && c.was.trim() ? i : -1)).filter((i) => i >= 0));
    if (words.size && words.size < changes.length) drop(words);
  }
  // More than one change left: which ones weren't asked for?
  if (review && changes.length > 1) {
    const answer = await review(reviewPrompt(text, changes, what));
    if (answer === null) return null;
    const extra = readReview(answer, changes.length);
    if (extra) for (const i of [...extra]) if (saysNumber(text, changes[i])) extra.delete(i);
    if (extra && extra.size) {
      if (extra.size === changes.length) return { html: page, out, other: true };
      drop(extra);
    }
  }
  return { html: page, out };
}
export const otherNote = (what) =>
  `Your edits changed other things than what was asked for, so they weren't used. Read the change to make again, find the exact part of the ${what} it's about, and output only the edit block for that. No explanation.`;
export const muchNote = (what) =>
  `Your edits changed a big part of the ${what}, but only a small change was asked for, so they weren't used. Output only the smallest edit block that does exactly what was asked. No explanation.`;

// before: the page as it was. reply: the AI's answer. text: what was asked. what: "website" or "game".
// ask(note, page): asks the AI once more about `page` -> its answer, "" when that failed, null when stopped.
// review(prompt): asks the AI a short question of its own, the same way.
// -> { html, note, left } (left: how many changes couldn't be placed), { note } when it only talked, or null (stopped).
export async function finishEdit({ before, reply, text, what = "website", ask, review }) {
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

  // No change in the answer at all, only words like "Done!" (or nothing): it gets one more try.
  if (!hasEditBlocks(reply) && !splitBuildReply(reply).html) {
    const said = splitBuildReply(reply).note;
    if (onlyTalk(said)) return { note: said };
    const again = await ask(nothingNote(what), before);
    if (again === null) return null;
    if (!hasEditBlocks(again) && !splitBuildReply(again).html) return { note: noChange(what) };
    reply = again;
  }

  if (hasEditBlocks(reply)) {
    note = editReplyNote(reply);
    if (!(await place(reply))) return null;
    // The blocks fit but put the same thing back
    if (html === before && !left) {
      const again = await ask(nothingNote(what), before);
      if (again === null) return null;
      if (hasEditBlocks(again) && !(await place(again))) return null;
    }
  } else {
    const whole = splitBuildReply(reply);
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

  // Only what was asked for: anything else the AI changed is put back
  let extras = 0;
  if (html !== before) {
    let r = await onlyAsked({ before, html, text, what, review });
    if (r && (r.much || r.other)) {
      const again = await ask(r.much ? muchNote(what) : otherNote(what), before);
      if (again === null) return null;
      const next = hasEditBlocks(again) ? applyEdits(before, again, { every, first: true }).html : before;
      const r2 = next !== before ? await onlyAsked({ before, html: titleFix(before, next, text) || next, text, what, review }) : null;
      if (next !== before && r2 === null) return null;
      if (!r2 || r2.much || r2.other) return { note: `The AI ${r.much ? `wanted to change a big part of the ${what} for this small request` : "changed something other than what you asked for"}, so I kept your ${what} as it was. Please ask again, and say which words or which part to change.` };
      r = r2;
      left = 0;
    }
    if (!r) return null;
    html = r.html;
    extras = r.out;
  }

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
  if (html === before) return { note: left ? "" : noChange(what), left };
  if (extras) note = [note, `The AI also wanted to change ${extras === 1 ? "one other thing" : `${extras} other things`} you didn't ask for, so I left ${extras === 1 ? "that" : "those"} as ${extras === 1 ? "it was" : "they were"}.`].filter(Boolean).join("\n\n");
  return { html, note, left, extras };
}
