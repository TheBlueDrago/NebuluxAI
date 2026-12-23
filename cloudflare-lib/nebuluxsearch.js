// Nebulux Search (owner 2026-12-23: "its not even supposed to be google ... its nebulux"): the search
// behind the Nebulux Browser, the Nebulux Search page (/search), Nebulux in Chrome and Orbit's browser.
// No DuckDuckGo, Google or Bing: it searches Wikipedia's free API and adds each topic's official website
// from Wikidata, so results lead to the real website of what was searched for, plus its Wikipedia page.
// - Wikipedia's text is CC BY-SA 4.0: every result from it says so and links to its article.
// - Wikidata is CC0 (public domain).
// - Answers are cached by Cloudflare for 10 minutes (cf.cacheTtl, never KV: KV's free tier allows only
//   1,000 writes a day for the whole site).
// - It's for finding websites, not for looking answers up: the AI doesn't search to answer questions.
// - Only the words searched for are sent (with this User-Agent, which Wikimedia asks every app for),
//   never who searched.
export const SEARCH_NAME = "Nebulux Search";
export const SEARCH_UA = "NebuluxSearch/1.0 (+https://nebuluxai.com)";
export const SEARCH_CREDIT = "Results from Wikipedia (CC BY-SA 4.0) and Wikidata";
const WIKI = "https://en.wikipedia.org/w/api.php";
const WIKIDATA = "https://www.wikidata.org/w/api.php";
const MAX_RESULTS = 10;

const clean = (s) => String(s || "").replace(/\s+/g, " ").trim();

// A typed address ("nebuluxai.com", "https://example.org/page") goes straight to that website.
export function addressOf(q) {
  const s = clean(q);
  if (!s || /\s/.test(s) || s.length > 300) return null;
  let u;
  try {
    u = new URL(/^https?:\/\//i.test(s) ? s : "https://" + s);
  } catch {
    return null;
  }
  const h = u.hostname.toLowerCase();
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,24}$/.test(h) || /^[\d.]+$/.test(h)) return null;
  return u.href;
}

async function getJson(url, fetchImpl) {
  const res = await fetchImpl(url, { headers: { "user-agent": SEARCH_UA, accept: "application/json" }, cf: { cacheTtl: 600, cacheEverything: true } });
  if (!res.ok) throw new Error("search " + res.status);
  return res.json();
}

// The official website of a Wikidata item (property P856), or null.
async function officialSite(id, fetchImpl) {
  try {
    const p = new URLSearchParams({ action: "wbgetclaims", format: "json", entity: id, property: "P856" });
    const d = await getJson(`${WIKIDATA}?${p}`, fetchImpl);
    const claims = (d && d.claims && d.claims.P856) || [];
    // the preferred one when there's a choice, otherwise the first that isn't marked deprecated
    const pick = claims.find((c) => c.rank === "preferred") || claims.find((c) => c.rank !== "deprecated");
    const url = pick && pick.mainsnak && pick.mainsnak.datavalue && pick.mainsnak.datavalue.value;
    return typeof url === "string" && /^https?:\/\/[^\s]+$/i.test(url) ? url : null;
  } catch {
    return null;
  }
}

// -> [{ title, url, snippet, source }] (source: "address", "official" or "wikipedia"), best first.
// Throws when Wikipedia can't be reached, so the caller can say search isn't working right now.
export async function nebuluxSearch(query, { fetchImpl = fetch, limit = 6 } = {}) {
  const q = clean(query).slice(0, 300);
  if (!q) return [];
  const out = [];
  const typed = addressOf(q);
  if (typed) out.push({ title: new URL(typed).hostname.replace(/^www\./, ""), url: typed, snippet: "Go to this website.", source: "address" });
  const p = new URLSearchParams({
    action: "query",
    format: "json",
    formatversion: "2",
    generator: "search",
    gsrsearch: q,
    gsrlimit: String(Math.min(10, Math.max(1, limit))),
    prop: "extracts|pageprops|info",
    exintro: "1",
    explaintext: "1",
    exsentences: "2",
    exlimit: "max",
    ppprop: "wikibase_item|disambiguation",
    inprop: "url",
    redirects: "1",
  });
  const data = await getJson(`${WIKI}?${p}`, fetchImpl);
  const pages = ((data && data.query && data.query.pages) || [])
    .filter((pg) => pg && !pg.missing && pg.fullurl && !(pg.pageprops && "disambiguation" in pg.pageprops))
    .sort((a, b) => (a.index || 0) - (b.index || 0));
  // official websites for the first few topics (one small question each, asked together)
  const sites = await Promise.all(pages.slice(0, 5).map((pg) => (/^Q\d+$/.test((pg.pageprops && pg.pageprops.wikibase_item) || "") ? officialSite(pg.pageprops.wikibase_item, fetchImpl) : null)));
  const seen = new Set(out.map((r) => r.url));
  pages.forEach((pg, i) => {
    const snippet = clean(pg.extract).slice(0, 320);
    const site = sites[i];
    if (site && !seen.has(site)) {
      seen.add(site);
      out.push({ title: `${pg.title}: official website`, url: site, snippet, source: "official" });
    }
    if (!seen.has(pg.fullurl)) {
      seen.add(pg.fullurl);
      out.push({ title: `${pg.title} - Wikipedia`, url: pg.fullurl, snippet, source: "wikipedia" });
    }
  });
  return out.slice(0, MAX_RESULTS);
}
