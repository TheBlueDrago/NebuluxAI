// The Arcade's search, its address, and the list of games with progress (owner 2026-12-25: typing on Home changed
// nothing, the search stayed when switching sections, and coming back from a game forgot where you were).
import { findGames, arcadeAddress, readArcadeAddress, arcade, leftArcadeAt, backToArcade } from "../src/lib/arcade.js";
import { onRequestPost as gameSave } from "../functions/api/apps/6a8b5eb7787b8a4d6a18f662/functions/game-save.js";

let bad = 0;
const assert = (c, m) => { if (!c) { bad++; process.exitCode = 1; } console.log((c ? "ok   " : "FAIL ") + m); };

const KINDS = { action: "Action", racing: "Racing", puzzle: "Puzzle", sports: "Sports" };
const games = [
  { name: "storm-strike", title: "Storm Strike", genre: "action", plays: 5 },
  { name: "blockstorm", title: "Blockstorm", genre: "puzzle", plays: 90 },
  { name: "the-storm", title: "The Storm", genre: "action", plays: 1 },
  { name: "storm", title: "Storm", genre: "racing", plays: 0 },
  { name: "sky-golf", title: "Sky Golf", genre: "sports", plays: 3 },
  { name: "cafe-run", title: "Café Run!", genre: "racing", plays: 7, nowPlaying: 2 },
  { name: "kart", title: "Kart Night", genre: "racing", plays: 50 },
];
const names = (q) => (findGames(games, q, KINDS) || ["(nothing typed)"]).map((g) => g.name || g).join();

assert(names("Storm") === "storm,storm-strike,the-storm,blockstorm", "Storm finds every game with it in the title, the closest first: " + names("Storm"));
assert(names("storm strike") === "storm-strike", "two words must both match");
assert(names("strike storm") === "storm-strike", "in any order");
assert(names("racing") === "cafe-run,kart,storm", "a kind of game works, the busiest first: " + names("racing"));
assert(names("night racing") === "kart", "a kind and a word together");
assert(names("cafe run") === "cafe-run" && names("CAFÉ") === "cafe-run", "accents, capitals and marks don't matter");
assert(names("storm-strike") === "storm-strike", "its web address works too");
assert(names("zzz") === "", "nothing found is an empty list, not every game");
assert(findGames(games, "", KINDS) === null && findGames(games, "   ", KINDS) === null && findGames(games, "!?", KINDS) === null, "nothing typed isn't a search");
assert(findGames([{ name: "x" }], "x", KINDS).length === 1, "a game without a title or a kind doesn't break it");
assert(findGames(games, "$(.*)", KINDS) === null && names("a.*b") === "", "signs aren't treated as a pattern");

const SECTIONS = ["home", "new", "top", "puzzle"];
assert(arcadeAddress("home", "") === "/chat/games", "Home has the plain address");
assert(arcadeAddress("puzzle", "") === "/chat/games?c=puzzle", "a section is in the address");
assert(arcadeAddress("home", " storm & co ") === "/chat/games?q=storm+%26+co", "so is the search");
for (const [c, q] of [["home", ""], ["puzzle", ""], ["home", "storm & co"], ["top", "café #1?"]]) {
  const back = readArcadeAddress(arcadeAddress(c, q).split("?")[1] ? "?" + arcadeAddress(c, q).split("?").slice(1).join("?") : "", SECTIONS);
  assert(back.cat === c && back.q === q, `"${c}" and "${q}" come back the same`);
}
assert(readArcadeAddress("?c=nonsense", SECTIONS).cat === "home" && readArcadeAddress("?c=constructor", SECTIONS).cat === "home", "an unknown section is Home");
assert(readArcadeAddress("?q=" + "a".repeat(500), SECTIONS).q.length === 80, "a very long search is cut");
assert(arcade.at === "" && arcade.games === null, "it starts empty");
{
  // Leaving a game goes back to the search it was opened from, in the same Arcade (the public one, or the one in the app).
  const kept = new Map(), store = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) };
  assert(backToArcade("/arcade", store) === "/arcade" && backToArcade("/chat/games", store) === "/chat/games", "a game opened from a link: Leave goes to that Arcade's first page");
  leftArcadeAt(arcadeAddress("home", "storm", "/arcade"), 640, store);
  assert(backToArcade("/arcade", store) === "/arcade?q=storm" && arcade.scroll === 640, "opened from a search: Leave goes back to it, and to the same place on the page");
  assert(backToArcade("/chat/games", store) === "/chat/games", "but not into the other Arcade");
  arcade.at = "";
  assert(backToArcade("/arcade", store) === "/arcade?q=storm", "also after the game's page was reloaded");
  const blocked = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } };
  leftArcadeAt("/chat/games?c=racing", 0, blocked);
  assert(backToArcade("/chat/games", blocked) === "/chat/games?c=racing", "blocked storage: it's remembered until a reload");
  assert(backToArcade("/chat/game", store) === "/chat/game", "only that Arcade's own address, not one that starts the same");
  arcade.at = ""; arcade.scroll = 0;
}

// The list of games with progress: names only, without the empty ones.
const store = new Map([["gamesave:u1:kart", '{"best":"9"}'], ["gamesave:u1:storm", "{}"], ["gamesave:u1:pong", '{"a":"1"}'], ["gamesave:u2:secret", '{"a":"1"}']]);
const env = {
  PUBLISHED_HTML: {
    async get(k, t) { const v = store.get(k) ?? null; return t === "json" && v ? JSON.parse(v) : v; },
    async list({ prefix }) { return { keys: [...store.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true }; },
  },
};
globalThis.caches = { default: { match: async () => undefined, put: async () => {}, delete: async () => true } };
globalThis.fetch = async (u, init) => {
  const auth = new Headers(init?.headers || u.headers || {}).get("authorization") || "";
  if (String(u.url || u).includes("/entities/User/me")) return /tok-u1/.test(auth) ? Response.json({ id: "u1", email: "u1@example.com", is_verified: true }) : Response.json({}, { status: 401 });
  return Response.json([]);
};
const ask = async (body, token = "tok-u1") => {
  const r = await gameSave({ request: new Request("https://nebuluxai.com/x", { method: "POST", headers: { "content-type": "application/json", ...(token ? { authorization: "Bearer " + token } : {}) }, body: JSON.stringify(body) }), env });
  return { status: r.status, data: await r.json() };
};
const list = await ask({ action: "names" });
assert(list.status === 200 && list.data.names?.sort().join() === "kart,pong", "names: only this account's games with progress: " + JSON.stringify(list.data));
assert(!JSON.stringify(list.data).includes("best"), "the saves themselves aren't sent");
assert((await ask({ action: "names" }, "")).status === 401, "signed out: refused");
assert(Object.keys((await ask({ action: "list" })).data.saves).length === 3, "Download my data still gets every save");

console.log(bad ? `\n${bad} FAILED` : "\nThe Arcade's search and memory work.");
