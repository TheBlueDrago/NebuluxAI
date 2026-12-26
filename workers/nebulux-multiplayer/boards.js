// The player's name as other people see it, and Storm Strike's lobby boards (best players, ranked, wins).
//
// The name comes from the player's browser: their Nebulux username, or "Anonymous" when they're signed out or
// haven't picked one. Someone could send anything, so it's checked again here: letters and numbers only, and a
// name with a swear word in it becomes the stand-in name.
//
// The boards keep only a username, the number and the character they play. A name that hasn't been back for
// BOARD_DAYS comes off. (Once this version is deployed, the Privacy Policy's "Playing online" line can say so.)
export const BOARD_DAYS = 60;
const DAY = 86400000;

const LEET = { 0: "o", 1: "i", 3: "e", 4: "a", 5: "s", 7: "t" };
const plain = (t) => t.toLowerCase().replace(/[013457]/g, (c) => LEET[c]).replace(/[^a-z ]/g, "");
// Anywhere in the name, spaces or not; and as a whole word (so "Dickens" or "Essex" are fine).
const ANYWHERE = ["fuck", "shit", "bitch", "cunt", "nigg", "slut", "whore", "porn", "faggot", "hitler", "asshole", "killyourself"];
const WORDS = ["dick", "pussy", "cock", "bastard", "fag", "retard", "rape", "sex", "nude", "nudes", "kys", "nazi", "penis", "vagina"];
const OFFICIAL = /nebulux|admin|moderator|official/i;

export function cleanName(raw, standIn) {
  const n = String(raw || "").replace(/[^A-Za-z0-9 _]/g, "").replace(/\s+/g, " ").trim().slice(0, 24).trim();
  const p = plain(n), tight = p.replace(/ /g, "");
  if (!n || OFFICIAL.test(n) || ANYWHERE.some((w) => tight.includes(w)) || p.split(" ").some((w) => WORDS.includes(w))) return standIn;
  return n;
}

// The board without the names that haven't been back for a while. Entries from before the date was kept count from now.
export const freshBoard = (list, now = Date.now()) => (Array.isArray(list) ? list : []).filter((x) => x && (!x.at || now - x.at < BOARD_DAYS * DAY));

// The board after `name` reports `val` for `field`. val null = no entry of their own yet. -> { list, changed }
export function boardAfter(list, field, { name, val, fig }, now = Date.now()) {
  const had = Array.isArray(list) ? list : [];
  const rows = freshBoard(had, now).map((x) => (x.at ? x : { ...x, at: now }));
  const old = rows.find((x) => x.name === name);
  if (val === null || val === undefined) return { list: rows, changed: rows.length !== had.length };
  // The same number again: only the date moves, at most once a day (it's one write).
  if (old && old[field] === val && now - old.at < DAY) return { list: rows, changed: rows.length !== had.length };
  const next = [...rows.filter((x) => x.name !== name), { name, [field]: val, fig, at: now }].sort((x, y) => y[field] - x[field]).slice(0, 10);
  return { list: next, changed: true };
}
// What the game gets: no dates.
export const shownBoard = (list, now = Date.now()) => freshBoard(list, now).map(({ at: _at, ...x }) => x);
