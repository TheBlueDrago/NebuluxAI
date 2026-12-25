// The Arcade's search, and what it remembers while the app is open (pages/chat/GamesFront.jsx).
// No "@/" imports, so scripts/test-arcade.mjs can run it.

// What it showed last. Coming back from a game shows this at once, and a request that fails never empties the
// page (owner 2026-12-25: Featured and Continue playing sometimes went missing). `at` is where the Arcade was when
// a game was opened, `scroll` how far down. Gone with a reload, and signing out reloads the page.
export const arcade = { at: "/chat/games", scroll: 0, games: null, progress: null, friends: null, nowPlaying: {} };

// The section and the search live in the address, so the Back button shows the same ones again.
export function arcadeAddress(cat, q) {
  const p = new URLSearchParams();
  if (cat && cat !== "home") p.set("c", cat);
  if ((q || "").trim()) p.set("q", q.trim().slice(0, 80));
  const s = p.toString();
  return "/chat/games" + (s ? "?" + s : "");
}
export function readArcadeAddress(search, sections) {
  const p = new URLSearchParams(search);
  return { cat: sections.includes(p.get("c")) ? p.get("c") : "home", q: (p.get("q") || "").slice(0, 80) };
}

// Every game that has all the words typed, in its title, its address or its kind ("storm", "racing", "block golf"),
// the best match first. null when nothing is typed. `kinds`: genre id -> its name.
const plain = (s) => String(s || "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
export function findGames(games, q, kinds = {}) {
  const typed = plain(q);
  if (!typed) return null;
  const words = typed.split(" ");
  const score = (g) => {
    const title = plain(g.title || g.name), all = `${title} ${plain(g.name)} ${plain(g.genre)} ${plain(kinds[g.genre])}`;
    if (!words.every((w) => all.includes(w))) return 0;
    if (title === typed) return 5;
    if (title.startsWith(typed)) return 4;
    if ((" " + title).includes(" " + typed)) return 3;
    return words.every((w) => title.includes(w)) ? 2 : 1;
  };
  return games
    .map((g) => [score(g), g])
    .filter(([s]) => s)
    .sort(([a, x], [b, y]) => b - a || (y.nowPlaying || 0) - (x.nowPlaying || 0) || (y.plays || 0) - (x.plays || 0))
    .map(([, g]) => g);
}
