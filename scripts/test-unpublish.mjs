// Offline test (2026-12-26): "Unpublish" takes a website or game offline for everyone but its owner and admins. It used
// to only leave the lists: anyone with the link could still open it, while the dashboard said visitors couldn't.
// The real functions run here; in-memory SQLite stands in for D1, a Map for KV. Run: node scripts/test-unpublish.mjs
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { useOwnDb, kvKey } from "../cloudflare-lib/published.js";
import { create, handleEntities } from "../cloudflare-lib/db.js";
import { sha } from "../cloudflare-lib/auth.js";
import { blockedKey } from "../cloudflare-lib/reports.js";
import { setShowcase } from "../cloudflare-lib/showcase.js";
import { isUnpublished, UNPUBLISHED_WHY } from "../cloudflare-lib/pagesource.js";
import { onRequestPost as siteHtml } from "../functions/api/apps/6a8b5eb7787b8a4d6a18f662/functions/get-site-html.js";
import { onRequestPost as gameHtml } from "../functions/api/apps/6a8b5eb7787b8a4d6a18f662/functions/get-game-html.js";
import { onRequest as showcase } from "../functions/api/apps/6a8b5eb7787b8a4d6a18f662/functions/showcase.js";
import { onRequestGet as published } from "../functions/published/[kind]/[name].js";

let failed = 0;
const assert = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) { failed++; process.exitCode = 1; } };
const sq = new DatabaseSync(":memory:");
sq.exec(readFileSync(new URL("../db/schema.sql", import.meta.url), "utf8"));
const db = {
  prepare(q) {
    let args = [];
    const st = {
      bind: (...a) => ((args = a), st),
      first: async (col) => { const r = sq.prepare(q).get(...args); return r === undefined ? null : col ? r[col] : { ...r }; },
      all: async () => ({ results: sq.prepare(q).all(...args).map((r) => ({ ...r })) }),
      run: async () => ({ meta: { changes: Number(sq.prepare(q).run(...args).changes) } }),
    };
    return st;
  },
  batch: async (list) => { const out = []; for (const s of list) out.push(await s.run()); return out; },
};
const store = new Map(), meta = new Map();
const KV = {
  async get(k, type) { const v = store.get(k); if (v == null) return null; return (typeof type === "string" ? type : type && type.type) === "json" ? JSON.parse(v) : v; },
  async getWithMetadata(k, type) { return { value: await KV.get(k, type), metadata: meta.get(k) || null }; },
  async put(k, v, o) { store.set(k, String(v)); if (o && o.metadata) meta.set(k, o.metadata); },
  async delete(k) { store.delete(k); meta.delete(k); },
  async list({ prefix = "" } = {}) { return { keys: [...store.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name, metadata: meta.get(name) })), list_complete: true }; },
};
const counts = new Map();
globalThis.caches = { default: { match: async (r) => (counts.has(r.url) ? new Response(counts.get(r.url)) : undefined), put: async (r, res) => { counts.set(r.url, await res.text()); } } };
const env = { DB: db, PUBLISHED_HTML: KV };
useOwnDb(db);

const mk = (email, role = "user") => create(db, "User", { system: true }, { email, full_name: email.split("@")[0], role });
const tokenFor = async (uid) => {
  const t = "nx_" + [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, "0")).join("");
  sq.prepare("INSERT INTO sessions (token_hash, user_id, expires) VALUES (?, ?, ?)").run(await sha(t), uid, Date.now() + 86400000);
  return t;
};
const ann = await mk("ann@site.com"), bob = await mk("bob@site.com"), boss = await mk("boss@site.com", "admin");
const T = { ann: await tokenFor(ann.id), bob: await tokenFor(bob.id), boss: await tokenFor(boss.id), nobody: null };
const row = (entity, id, by, data, when = "2026-12-01T00:00:00.000Z") => sq.prepare("INSERT INTO rows VALUES (?, ?, ?, ?, ?, ?)").run(entity, id, by, when, when, JSON.stringify(data));
const set = (id, data) => sq.prepare("UPDATE rows SET data = ? WHERE id = ?").run(JSON.stringify(data), id);
const PAGE = (t) => `<!doctype html><html><head><title>${t}</title></head><body><p>${t} secret words</p></body></html>`;
for (const [entity, id, kind, name] of [["PublishedSite", "s1", "site", "bakery"], ["PublishedSite", "s2", "site", "open"], ["PublishedGame", "g1", "game", "jumper"], ["PublishedGame", "g2", "game", "runner"]]) {
  row(entity, id, ann.id, { name, title: name, hidden: false });
  await KV.put(kvKey(kind, name), PAGE(name), { metadata: { owner: ann.id } });
}
const post = async (fn, token, body) => {
  const jobs = [];
  const res = await fn({ request: new Request("https://nebuluxai.com/x", { method: "POST", headers: { "content-type": "application/json", ...(token ? { authorization: "Bearer " + token } : {}) }, body: JSON.stringify(body) }), env, waitUntil: (p) => jobs.push(p) });
  await Promise.allSettled(jobs);
  return res.json();
};
const direct = async (kind, name) => { const r = await published({ request: new Request(`https://nebuluxai.com/published/${kind}/${name}`), params: { kind, name }, env, waitUntil() {} }); return r.text(); };
const real = (html, t) => String(html).includes(`${t} secret words`);
const offline = (html, t) => !real(html, t) && String(html).includes(UNPUBLISHED_WHY);
const gallery = async () => (await post(showcase, null, { action: "list" })).sites.map((s) => s.name).sort().join();
await setShowcase(KV, "bakery", { owner: ann.id, title: "Bakery" });
await setShowcase(KV, "open", { owner: ann.id, title: "Open" });

// Published: everyone
for (const who of ["nobody", "bob", "ann", "boss"]) assert(real((await post(siteHtml, T[who], { name: "bakery" })).html, "bakery") && real((await post(gameHtml, T[who], { name: "jumper" })).html, "jumper"), `published: ${who} can open the website and the game`);
assert(real(await direct("site", "bakery"), "bakery") && real((await post(siteHtml, null, { name: "bakery", serve: true })).html, "bakery"), "and visitors at its address");
assert((await gallery()) === "bakery,open", "both are in the gallery");

// Unpublished, the way the dashboard does it
const update = (entity, id, who, data) => handleEntities(db, { id: who.id, role: who.role, email: who.email }, "PUT", `entities/${entity}/${id}`, "", data);
assert((await update("PublishedSite", "s1", bob, { hidden: true })).status === 403, "someone else may not change its record");
assert(real(await direct("site", "bakery"), "bakery"), "someone else can't unpublish it");
await update("PublishedSite", "s1", ann, { hidden: true });
await update("PublishedGame", "g1", ann, { hidden: true });
assert(JSON.parse(sq.prepare("SELECT data FROM rows WHERE id = 's1'").get().data).hidden === true, "its owner can");
const plays = () => JSON.stringify([...store.entries()].filter(([k]) => /play/i.test(k)));
const before = plays();
for (const who of ["nobody", "bob"]) {
  assert(offline((await post(siteHtml, T[who], { name: "bakery" })).html, "bakery"), `unpublished: ${who} can't open the website`);
  assert(offline((await post(gameHtml, T[who], { name: "jumper" })).html, "jumper"), `unpublished: ${who} can't open the game`);
}
assert(plays() === before, "and that isn't counted as a play");
assert(offline((await post(siteHtml, null, { name: "bakery", serve: true })).html, "bakery"), "nor visitors at its address");
assert(offline((await post(siteHtml, T.ann, { name: "bakery", serve: true })).html, "bakery"), "(the public address is the same for its owner: it shows what visitors see)");
assert(offline(await direct("site", "bakery"), "bakery") && offline(await direct("game", "jumper"), "jumper"), "nor through /published/");
for (const who of ["ann", "boss"]) assert(real((await post(siteHtml, T[who], { name: "bakery" })).html, "bakery") && real((await post(gameHtml, T[who], { name: "jumper" })).html, "jumper"), `${who === "ann" ? "its owner" : "an admin"} still can`);
assert((await gallery()) === "open", "it's out of the gallery while it's offline");
assert(real(await direct("site", "open"), "open") && real(await direct("game", "runner"), "runner"), "their other pages stay online");

// The public list of pages: others see that the name is taken, and nothing else about an unpublished page
set("g1", { name: "jumper", title: "My secret game", description: "Only for me", ownerName: "Ann", hidden: true });
const ask = async (who, q, path = "") => (await handleEntities(db, who && { id: who.id, role: who.role, email: who.email }, "GET", "entities/PublishedGame" + path, q ? "?q=" + encodeURIComponent(JSON.stringify(q)) : "")).body;
for (const [who, what] of [[null, "someone signed out"], [bob, "someone else"]]) {
  const [rec] = await ask(who, { name: "jumper" });
  assert(rec && rec.name === "jumper" && rec.hidden === true && rec.created_by_id === ann.id && !/secret|Only for me|"Ann"/.test(JSON.stringify([rec, await ask(who, null, "/g1"), await ask(who)])), `${what} sees only that the name is taken`);
  assert((await ask(who, { title: "My secret game" })).length === 0 && (await ask(who, { title: "My secret game" }, "/count")).count === 0, "and can't find out more by asking about it");
}
for (const who of [ann, boss]) assert((await ask(who, { title: "My secret game" }))[0].description === "Only for me", `${who === ann ? "its owner" : "an admin"} sees all of it`);
assert((await ask(bob, { name: "runner" }))[0].title === "runner", "a published page's record stays as it was");

// A copycat record with the same name
row("PublishedSite", "s9", bob.id, { name: "open", hidden: true }, "2026-12-20T00:00:00.000Z");
assert(real(await direct("site", "open"), "open") && real((await post(siteHtml, null, { name: "open", serve: true })).html, "open") && (await gallery()) === "open", "someone else's hidden record with the same name doesn't take a website offline");
row("PublishedSite", "s8", bob.id, { name: "bakery", hidden: false }, "2026-12-20T00:00:00.000Z");
assert(offline(await direct("site", "bakery"), "bakery") && offline((await post(siteHtml, T.bob, { name: "bakery" })).html, "bakery"), "nor does one bring it back, or let them read it");

// Taken down by us: our own words, for everyone
await KV.put(blockedKey("site", "bakery"), "2026-12-26");
assert(!(await direct("site", "bakery")).includes(UNPUBLISHED_WHY) && !real(await direct("site", "bakery"), "bakery") && !real((await post(siteHtml, T.ann, { name: "bakery" })).html, "bakery"), "a page we took down keeps its own message, for its owner too");
await KV.delete(blockedKey("site", "bakery"));

// Taken down with the Monitor, then restored: a page its owner had unpublished doesn't go online by itself
const { setBlocked } = await import(new URL("../cloudflare-lib/reports.js", import.meta.url).href);
const asBoss = new Request("https://nebuluxai.com/", { headers: { authorization: "Bearer " + T.boss } });
const rowOf = (id) => JSON.parse(sq.prepare("SELECT data FROM rows WHERE id = ?").get(id).data);
for (const twice of [false, true]) {
  await setBlocked(KV, asBoss, "game", "jumper", true);
  if (twice) await setBlocked(KV, asBoss, "game", "jumper", true);
  assert(!real(await direct("game", "jumper"), "jumper") && !(await direct("game", "jumper")).includes(UNPUBLISHED_WHY), `an unpublished game we take down${twice ? " twice" : ""} is taken down`);
  await setBlocked(KV, asBoss, "game", "jumper", false);
  assert(offline(await direct("game", "jumper"), "jumper") && rowOf("g1").hidden === true && real((await post(gameHtml, T.ann, { name: "jumper" })).html, "jumper"), "restored, it's its owner's again, and still offline for everyone else");
}
await setBlocked(KV, asBoss, "game", "runner", true);
assert(!real(await direct("game", "runner"), "runner"), "a game that was online is taken down");
await setBlocked(KV, asBoss, "game", "runner", false);
assert(real(await direct("game", "runner"), "runner") && real((await post(gameHtml, null, { name: "runner" })).html, "runner"), "and online again when it's restored");

// Back online
await update("PublishedSite", "s1", ann, { hidden: false });
set("g1", { name: "jumper", title: "jumper", hidden: false });
assert(real(await direct("site", "bakery"), "bakery") && real((await post(gameHtml, null, { name: "jumper" })).html, "jumper") && (await gallery()) === "bakery,open", "published again, it's all back");
assert(!isUnpublished(null, null) && !isUnpublished({ created_by_id: "u" }, null) && isUnpublished({ hidden: true, created_by_id: "u" }, { id: "v", role: "user" }) && isUnpublished({ hidden: true }, {}), "the rule itself");

// The word means the same on every screen: offline, with nothing deleted. Deleting has a button of its own.
const src = (f) => readFileSync(new URL("../src/" + f, import.meta.url), "utf8");
const dash = src("components/designer/SiteDashboard.jsx");
assert(/const offlineBtn = site \? <Btn onClick=\{toggleHidden\}>[^\n]*Republish[^\n]*Unpublish/.test(dash) && (dash.match(/ Unpublish</g) || []).length === 1 && !/unpublish\}/.test(dash), "in the designer's dashboard, Unpublish only takes the website offline");
assert(/<Btn danger onClick=\{remove\}><Trash2 [^>]*\/> Delete<\/Btn>/.test(dash) && /Delete the published \$\{siteName\}\?[^`]*can't be undone[^`]*use Unpublish instead/.test(dash), "and Delete says what's lost before it deletes");
assert(["components/designer/SiteDashboard.jsx", "components/profile/PublishedSites.jsx", "components/profile/PublishedGames.jsx", "pages/chat/DesignerDashboard.jsx"].every((f) => !/· hidden|>\s*Hidden\s*<|\/> (?:Hide|Show) it<|"Hidden:/.test(src(f))), "no screen calls it something else");

console.log(failed ? `\n${failed} FAILED` : "\nall passed");
process.exit(failed ? 1 : 0);
