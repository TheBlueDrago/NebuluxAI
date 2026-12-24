// Nebulux Search (cloudflare-lib/nebuluxsearch.js), offline with a pretend fetch. The owner, 2026-12-23: the Nebulux
// Browser's search is Nebulux's own, not DuckDuckGo or Google, and the AI doesn't search the web to answer questions.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { nebuluxSearch, addressOf, SEARCH_UA, SEARCH_CREDIT } from "../cloudflare-lib/nebuluxsearch.js";

let failed = 0;
const assert = (ok, label) => {
  console.log((ok ? "ok   " : "FAIL ") + label);
  if (!ok) failed++;
};
const root = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, root), "utf8");

// A pretend Wikipedia and Wikidata. Every address asked for is kept, to check nothing else is asked.
const asked = [];
const wiki = {
  query: {
    pages: [
      { index: 2, title: "Python (programming language)", fullurl: "https://en.wikipedia.org/wiki/Python_(programming_language)", extract: "Python is a high-level programming language.", pageprops: { wikibase_item: "Q28865" } },
      { index: 1, title: "Python", fullurl: "https://en.wikipedia.org/wiki/Python", extract: "Python may refer to:", pageprops: { wikibase_item: "Q747452", disambiguation: "" } },
      { index: 3, title: "Pythonidae", fullurl: "https://en.wikipedia.org/wiki/Pythonidae", extract: "The Pythonidae are a family of snakes.", pageprops: { wikibase_item: "Q190543" } },
    ],
  },
};
const claims = {
  Q28865: { claims: { P856: [{ rank: "deprecated", mainsnak: { datavalue: { value: "http://old.python.example" } } }, { rank: "normal", mainsnak: { datavalue: { value: "https://www.python.org/" } } }] } },
  Q190543: { claims: {} },
};
const reply = (obj, status = 200) => ({ ok: status < 400, status, json: async () => obj });
function fakeFetch({ wikiDown = false, wikidataDown = false } = {}) {
  return async (url, init) => {
    asked.push({ url: String(url), ua: init && init.headers && init.headers["user-agent"] });
    const u = new URL(url);
    if (u.hostname === "en.wikipedia.org") return wikiDown ? reply({}, 503) : reply(wiki);
    if (u.hostname === "www.wikidata.org") return wikidataDown ? reply({}, 500) : reply(claims[u.searchParams.get("entity")] || { claims: {} });
    throw new Error("Nebulux Search asked a website it shouldn't: " + url);
  };
}

{
  const r = await nebuluxSearch("python", { fetchImpl: fakeFetch() });
  assert(asked.every((a) => /^https:\/\/(en\.wikipedia\.org|www\.wikidata\.org)\//.test(a.url)), "only Wikipedia and Wikidata are asked (no DuckDuckGo, Google or Bing)");
  assert(asked.every((a) => a.ua === SEARCH_UA), "every question carries the Nebulux Search User-Agent Wikimedia asks for");
  assert(asked.every((a) => !/@|narra|token|user/i.test(a.url)), "nothing about who searched is sent, only the words");
  assert(r[0] && r[0].url === "https://www.python.org/" && r[0].source === "official", "a topic's official website comes first (Wikidata P856, not a deprecated one)");
  assert(r[1] && r[1].url === "https://en.wikipedia.org/wiki/Python_(programming_language)" && r[1].source === "wikipedia", "then its Wikipedia article");
  assert(!r.some((x) => x.url === "https://en.wikipedia.org/wiki/Python"), "disambiguation pages are left out");
  assert(r.some((x) => x.url === "https://en.wikipedia.org/wiki/Pythonidae") && !r.some((x) => /Pythonidae: official/.test(x.title)), "a topic with no official website still has its article");
  assert(r.every((x) => x.title && x.url && typeof x.snippet === "string"), "every result has a title, an address and a snippet");
  assert(new Set(r.map((x) => x.url)).size === r.length, "no address is listed twice");
  assert(/Wikipedia/.test(SEARCH_CREDIT) && /CC BY-SA/.test(SEARCH_CREDIT), "the results credit Wikipedia and its license");
}
{
  asked.length = 0;
  const r = await nebuluxSearch("python", { fetchImpl: fakeFetch({ wikidataDown: true }) });
  assert(r.length >= 2 && r.every((x) => x.source === "wikipedia"), "if Wikidata is down, the Wikipedia results still come");
  let threw = false;
  try {
    await nebuluxSearch("python", { fetchImpl: fakeFetch({ wikiDown: true }) });
  } catch {
    threw = true;
  }
  assert(threw, "if Wikipedia is down it says so (the browser shows 'Search isn't working right now')");
  assert((await nebuluxSearch("   ", { fetchImpl: fakeFetch() })).length === 0, "no words, no search");
}
{
  asked.length = 0;
  const r = await nebuluxSearch("nebuluxai.com", { fetchImpl: fakeFetch() });
  assert(r[0] && r[0].url === "https://nebuluxai.com/" && r[0].source === "address", "a typed address is offered first");
  assert(addressOf("hello world") === null && addressOf("127.0.0.1") === null && addressOf("just-a-word") === null, "words, raw IP numbers and single words aren't addresses");
  assert(addressOf("https://example.org/page") === "https://example.org/page", "a full address stays as it was typed");
}

// Every place that searched DuckDuckGo or Google now uses Nebulux Search.
{
  const browse = read("functions/api/apps/6a8b5eb7787b8a4d6a18f662/functions/web-browse.js");
  assert(/import \{ nebuluxSearch, SEARCH_CREDIT \}/.test(browse) && !/duckduckgo\.com/i.test(browse), "the Nebulux Browser's search uses Nebulux Search");
  assert(/results: found\.filter\(\(r\) => publicUrl\(r\.url\)\)/.test(browse), "search results are only public web addresses");
  const orbit = read("functions/v1/orbit.js");
  assert(!/web_search|web_open|duckduckgo\.com/i.test(orbit), "the old Orbit route no longer searches or opens pages (Orbit's own server does, with Nebulux Search)");
  const agent = read("src/lib/browserAgent.js");
  assert(/step: \(step\) => \(step\?\.do === "search" \? searchNote\(step\.q\) : askChrome/.test(agent), "with Nebulux in Chrome, a search is Nebulux Search in the chat and opens nothing");
  const sw = read("nebulux-in-chrome/sw.js");
  assert(!/google\.com\/search/.test(sw) && /if \(what === "search"\) return \{ error:/.test(sw), "the Chrome extension never opens a Google search");
  const tabs = read("src/components/code/NebuluxBrowser.jsx");
  assert(!/icons\.duckduckgo\.com/.test(tabs) && /<Globe /.test(tabs), "browser tabs don't load icons from DuckDuckGo");
  const rules = read("cloudflare-lib/browsercontrol.js");
  assert(/Never use it to look up the answer to a question/.test(rules), "the AI is told the browser isn't for looking up answers");
  const chat = read("functions/api/apps/6a8b5eb7787b8a4d6a18f662/functions/chatCompletion.js");
  assert(/export const GOOGLE_WEB_SEARCH_ON = false;/.test(chat) && /const search = GOOGLE_WEB_SEARCH_ON && /.test(chat), "chats don't search Google for answers (switch off)");
  assert(/export const WEB_SEARCH_SETTING = false;/.test(read("src/lib/aiStream.js")), "the Web search setting is hidden while it's off");

  // No DuckDuckGo or Google search anywhere in the app, its server code or the extension. (The owner's own
  // Monitor has a "Search the web" link for checking a business; it opens in the owner's browser, not for users.)
  const bad = [];
  const walk = (dir) => {
    for (const name of readdirSync(new URL(dir, root))) {
      const p = join(dir, name).replace(/\\/g, "/");
      if (/node_modules|\/monitor\//.test(p)) continue;
      const s = statSync(new URL(p, root));
      if (s.isDirectory()) walk(p + "/");
      else if (/\.(m?js|jsx|html|json)$/.test(name) && /duckduckgo\.com|google\.com\/search/i.test(read(p))) bad.push(p);
    }
  };
  ["src/", "cloudflare-lib/", "functions/", "nebulux-in-chrome/"].forEach(walk);
  assert(bad.length === 0, "no DuckDuckGo or Google search left in the app" + (bad.length ? ": " + bad.join(", ") : ""));
}

// The Terms and Privacy Policy say the same.
{
  const legal = read("src/pages/Legal.jsx").replace(/\s+/g, " ");
  assert(!/DuckDuckGo/.test(legal), "the Terms and Privacy Policy don't name DuckDuckGo any more");
  assert(/Searching in it uses <strong>Nebulux Search<\/strong>, our own search\. It finds websites, not answers/.test(legal), "the Terms say what Nebulux Search is");
  assert(/<strong>Wikipedia, Wikidata and the websites you open<\/strong>/.test(legal) && /sends only the words searched for to Wikipedia and Wikidata/.test(legal), "the Privacy Policy says only the search words go to Wikipedia and Wikidata");
  assert(/Nebulux AI doesn't search the web to answer questions\./.test(legal) && !/search Google first/.test(legal) && !/Google may also search the web/.test(legal), "the Terms no longer say the AI searches Google");
  assert(!/Settings → Capabilities → Web search/.test(legal), "no setting is named that isn't shown");
}

console.log(failed ? `\n${failed} check(s) failed` : "\nall Nebulux Search checks passed");
process.exit(failed ? 1 : 0);
