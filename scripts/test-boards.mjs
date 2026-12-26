// The match server's names and Storm Strike's lobby boards (workers/nebulux-multiplayer/boards.js), and the worker
// itself with pretend sockets: joining the lobby, scores, and what other players get. Nothing real is touched.
// Run: node scripts/test-boards.mjs
import { cleanName, freshBoard, boardAfter, shownBoard, BOARD_DAYS } from "../workers/nebulux-multiplayer/boards.js";
import { Arena } from "../workers/nebulux-multiplayer/worker.js";

let failed = 0;
const assert = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) failed++; };
const DAY = 86400000, now = Date.parse("2026-12-25T12:00:00Z");

// ---- names
assert(cleanName("StarFox", "Player") === "StarFox" && cleanName("  Moon   Cat ", "Player") === "Moon Cat", "a normal username is shown as it is");
assert(cleanName("Dickens Essex", "Player") === "Dickens Essex" && cleanName("Grape Soda", "Player") === "Grape Soda", "words that only look bad are fine");
for (const bad of ["fuck you", "sh1t head", "F U C K", "big d1ck", "Nebulux Admin", "", "<<>>", null]) assert(cleanName(bad, "Player") === "Player", `"${bad}" becomes the stand-in name`);
assert(cleanName("x".repeat(60), "Player").length === 24, "names are at most 24 characters");
assert(cleanName("Zoë <b>K</b>", "Player") === "Zo bKb", "no other characters get through");

// ---- the board
let r = boardAfter([], "trophies", { name: "Ann", val: 50, fig: 3 }, now);
assert(r.changed && r.list[0].name === "Ann" && r.list[0].at === now, "a first score goes on, with the date");
assert(!("at" in shownBoard(r.list, now)[0]) && shownBoard(r.list, now)[0].trophies === 50, "players get the name and number, not the date");
assert(!boardAfter(r.list, "trophies", { name: "Ann", val: 50, fig: 3 }, now + 3600000).changed, "the same number again the same day writes nothing");
let later = boardAfter(r.list, "trophies", { name: "Ann", val: 50, fig: 3 }, now + 2 * DAY);
assert(later.changed && later.list[0].at === now + 2 * DAY && later.list.length === 1, "coming back another day keeps them on");
r = boardAfter(later.list, "trophies", { name: "Bo", val: 90, fig: 1 }, now + 3 * DAY);
assert(r.list.map((x) => x.name).join() === "Bo,Ann", "best first");
assert(freshBoard(r.list, now + 2 * DAY + BOARD_DAYS * DAY).map((x) => x.name).join() === "Bo", `a name that hasn't been back for ${BOARD_DAYS} days comes off`);
r = boardAfter([{ name: "Old", trophies: 70, fig: 0 }], "trophies", { name: "Cy", val: 5, fig: 0 }, now);
assert(r.list.length === 2 && r.list[0].at === now, "entries from before dates were kept count from now");
assert(boardAfter([], "rp", { name: "Cy", val: null }, now).changed === false, "no ranked points yet: not on that board");
let many = [];
for (let i = 0; i < 14; i++) many = boardAfter(many, "wins", { name: "P" + i, val: i, fig: 0 }, now).list;
assert(many.length === 10 && many[0].name === "P13", "only the ten best");

// ---- the worker, with pretend sockets
const stored = new Map(), sockets = [];
const arena = new Arena({ getWebSockets: () => sockets, storage: { get: async (k) => stored.get(k), put: async (k, v) => void stored.set(k, v), getAlarm: async () => null, setAlarm: async () => {} } });
const player = () => {
  let a = { id: "id" + sockets.length, match: null, joined: false, sec: 0, n: 0 };
  const ws = { got: [], send: (s) => ws.got.push(JSON.parse(s)), deserializeAttachment: () => a, serializeAttachment: (v) => (a = v), close() {} };
  sockets.push(ws);
  return ws;
};
const say = (ws, m) => arena.webSocketMessage(ws, JSON.stringify(m));
const one = player(), two = player(), anon = player();
await say(one, { t: "join", name: "StarFox", fig: 2, q: "lobby" });
await say(two, { t: "join", name: "fuck this", fig: 1, q: "lobby" });
await say(anon, { t: "join", name: "Anonymous", fig: 0, q: "lobby" });
assert(one.got.some((m) => m.t === "ljoin" && m.name === "Player") && !JSON.stringify(one.got).includes("fuck"), "nobody sees a name with a swear word");
await say(one, { t: "score", trophies: 120, rp: null, wins: 2 });
await say(two, { t: "score", trophies: 999, rp: 10, wins: 9 });
await say(anon, { t: "score", trophies: 500, rp: 10, wins: 9 });
const top = [...one.got].reverse().find((m) => m.t === "top");
assert(top.top.length === 1 && top.top[0].name === "StarFox" && top.top[0].trophies === 120 && !("at" in top.top[0]), "only people with a username get on the board");
assert(top.topR.length === 0 && top.topW[0].wins === 2, "ranked stays empty until they're placed");
const late = player();
await say(late, { t: "join", name: "Late", fig: 0, q: "lobby" });
assert(late.got.find((m) => m.t === "lobby").top[0].name === "StarFox", "someone who walks in sees the board");

console.log(failed ? `\n${failed} failed` : "\nall board checks passed");
process.exit(failed ? 1 : 0);
