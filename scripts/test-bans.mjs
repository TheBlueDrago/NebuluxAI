// Offline test for bans and blocks (cloudflare-lib/bans.js): an account an admin banned or
// blocked can't publish, use promo codes, claim referral credits, invite team members or feature
// a site, its websites and games are offline until it's lifted (as the Terms say), and editing its own
// User row can't lift that. Base44 (fetch) and KV are faked.
// Run: node scripts/test-bans.mjs
const assert = (c, m) => {
  if (!c) {
    console.error("FAIL", m);
    process.exitCode = 1;
  } else console.log("ok", m);
};
const R = (p) => new URL("../" + p, import.meta.url).href;
const { blockedBy, accountBlocked } = await import(R("cloudflare-lib/bans.js"));

const now = new Date("2026-09-24T12:00:00Z");
const later = "2026-09-25T12:00:00Z";
const earlier = "2026-09-23T12:00:00Z";
assert(!blockedBy({ id: "u" }, null, now), "an ordinary account isn't blocked");
assert(blockedBy({ id: "u" }, { banned: true }, now), "an admin ban blocks");
assert(blockedBy({ id: "u" }, { blockedUntil: later }, now) && !blockedBy({ id: "u" }, { blockedUntil: earlier }, now), "a timed block lasts until it ends");
assert(blockedBy({ id: "u", banned: false, blockedUntil: null }, { banned: true }, now), "clearing the flags on your own User row doesn't lift an admin ban");
assert(blockedBy({ id: "u", banned: true }, null, now), "the User row can still add a block");

const store = new Map();
const kv = {
  get: async (k, t) => (store.has(k) ? (t === "json" ? JSON.parse(store.get(k)) : store.get(k)) : null),
  put: async (k, v) => store.set(k, String(v)),
  delete: async (k) => store.delete(k),
  list: async () => ({ keys: [] }),
  getWithMetadata: async (k) => ({ value: store.get(k) ?? null, metadata: null }),
};
assert(!(await accountBlocked(kv, { id: "boss", role: "admin", banned: true })), "an admin is never locked out");
assert(!(await accountBlocked({ get: async () => { throw new Error("down"); } }, { id: "u" })), "if KV can't be read, only the User row counts");

// The endpoints, as a banned user.
let me = { id: "bad1", email: "bad@example.com", role: "user", full_name: "Bad" };
store.set("grant:bad1", JSON.stringify({ banned: true }));
store.set("promos", "[]");
globalThis.fetch = async (url) => {
  const p = new URL(String(url)).pathname;
  if (p.endsWith("/entities/User/me")) return new Response(JSON.stringify(me));
  if (p.includes("/entities/")) return new Response("[]");
  return new Response("{}");
};
const F = "functions/api/apps/6a8b5eb7787b8a4d6a18f662/functions/";
const call = async (name, body) => {
  const mod = await import(R(F + name + ".js"));
  const request = new Request("https://x/", { method: "POST", headers: { authorization: "Bearer t", "content-type": "application/json", "cf-connecting-ip": "5.5.5.5" }, body: JSON.stringify(body) });
  const res = await (mod.onRequestPost || mod.onRequest)({ request, env: { PUBLISHED_HTML: kv } });
  return { status: res.status, data: await res.json().catch(() => ({})) };
};
const writesBefore = store.size;
for (const [name, body, what] of [
  ["publish-site", { name: "mysite", html: "<!DOCTYPE html><html><body><h1>Hi</h1></body></html>" }, "publishing a site"],
  ["publish-game", { name: "mygame", html: "<!DOCTYPE html><html><body><canvas></canvas></body></html>", title: "G" }, "publishing a game"],
  ["redeem-promo", { code: "ANYTHING" }, "redeeming a promo code"],
  ["promo-discount", { code: "ANYTHING", productId: "pro" }, "checking a discount code"],
  ["team-invite", { emails: ["friend@example.com"] }, "inviting team members"],
  ["showcase", { action: "set", name: "mysite", on: true }, "featuring a site in the gallery"],
]) {
  const r = await call(name, body);
  assert(r.status === 403 && /blocked/.test(r.data.error || ""), `a banned account is refused ${what}`);
}
assert(store.size === writesBefore, "and nothing was saved");

// Banned people can still reach us and report pages.
const contact = await call("contact", { action: "send", topic: "account", message: "Why was I blocked?" });
assert(contact.status === 200, "a banned account can still contact us");

// Once the ban is lifted, the same calls go through to their normal checks.
store.set("grant:bad1", JSON.stringify({ banned: false }));
const r = await call("redeem-promo", { code: "ANYTHING" });
assert(r.status === 400 && !/blocked/.test(r.data.error || ""), "after the ban is lifted, a wrong code gets the normal answer");

// A page written straight into the database (not published through the app) by a banned
// account isn't served; the same kind of page from anyone else still is.
{
  const { pageFor } = await import(R("cloudflare-lib/pagesource.js"));
  const rows = { spam: [{ id: "r1", name: "spam", html: "<!DOCTYPE html><html><body><h1>Hello</h1></body></html>", created_by_id: "bad1", created_date: "2026-09-01" }],
    fine: [{ id: "r2", name: "fine", html: "<!DOCTYPE html><html><body><h1>Hello</h1></body></html>", created_by_id: "good1", created_date: "2026-09-01" }] };
  globalThis.fetch = async (url) => {
    const u = new URL(String(url));
    if (u.pathname.includes("/entities/PublishedSite")) {
      const q = JSON.parse(u.searchParams.get("q") || "{}");
      return new Response(JSON.stringify(rows[q.name] || []));
    }
    return new Response("[]");
  };
  store.set("grant:bad1", JSON.stringify({ banned: true }));
  const req = new Request("https://x/");
  const banned = await pageFor(req, kv, "site", "spam");
  assert(banned && banned.removed && !banned.html, "a banned owner's direct-write page isn't served");
  const fine = await pageFor(req, kv, "site", "fine");
  assert(fine && fine.html && fine.html.includes("Hello"), "someone else's is");
}

// Suspended, banned or removed: the websites and games they published through the app go offline, and come
// back when it's lifted (Terms, "Suspension and removal").
{
  const { pageFor, ownerOffline, OFFLINE_WHY } = await import(R("cloudflare-lib/pagesource.js"));
  const { applyGrant } = await import(R("cloudflare-lib/credits.js"));
  const { OFFLINE_KEY, forgetRemoved } = await import(R("cloudflare-lib/bans.js"));
  const { useOwnDb } = await import(R("cloudflare-lib/published.js"));
  const doc = (t) => `<!DOCTYPE html><html><body><h1>${t}</h1></body></html>`;
  const recs = { PublishedSite: [{ id: "s1", name: "shop", html: "", created_by_id: "sus1", created_date: "2026-09-01" }, { id: "s2", name: "blog", html: "", created_by_id: "good1", created_date: "2026-09-01" }],
    PublishedGame: [{ id: "g1", name: "tag", html: "", created_by_id: "sus1", created_date: "2026-09-01" }, { id: "g2", name: "golf", html: "", created_by_id: "good1", created_date: "2026-09-01" }] };
  globalThis.fetch = async (url) => {
    const u = new URL(String(url)), m = /\/entities\/(PublishedSite|PublishedGame)$/.exec(u.pathname);
    if (!m) return new Response("[]");
    const q = JSON.parse(u.searchParams.get("q") || "{}");
    return new Response(JSON.stringify(recs[m[1]].filter((x) => !q.name || x.name === q.name)));
  };
  const pages = { "site:shop": [doc("Shop"), "sus1"], "site:blog": [doc("Blog"), "good1"], "game:tag": [doc("Tag"), "sus1"], "game:golf": [doc("Golf"), "good1"] };
  const kv2 = { ...kv, get: async (k, t) => (pages[k] ? pages[k][0] : kv.get(k, t)), getWithMetadata: async (k) => (pages[k] ? { value: pages[k][0], metadata: { owner: pages[k][1] } } : { value: null, metadata: null }) };
  store.set("showcase", JSON.stringify({ shop: { owner: "sus1", title: "Shop", added: "2026-09-02" }, blog: { owner: "good1", title: "Blog", added: "2026-09-01" } }));
  const req = new Request("https://x/");
  const open = async (kind, name) => (await pageFor(req, kv2, kind, name)) || {};
  const post = async (name, body) => (await (await import(R(F + name + ".js"))).onRequestPost({ request: new Request("https://x/", { method: "POST", headers: { "cf-connecting-ip": "6.6.6." + Math.floor(Math.random() * 250) }, body: JSON.stringify(body) }), env: { PUBLISHED_HTML: kv2 } })).json();
  const lists = async () => {
    const plays = await (await (await import(R(F + "game-plays.js"))).onRequest({ request: req, env: { PUBLISHED_HTML: kv2 } })).json();
    const gallery = await (await (await import(R(F + "showcase.js"))).onRequest({ request: req, env: { PUBLISHED_HTML: kv2 } })).json();
    return { out: plays.takenDown.join(), gallery: gallery.sites.map((s) => s.name).join() };
  };
  assert((await open("site", "shop")).html && (await open("game", "tag")).html, "before: the website and the game are online");
  await applyGrant(kv2, "sus1", { blockedUntil: new Date(Date.now() + 864e5).toISOString() });
  let s = await open("site", "shop"), g = await open("game", "tag");
  assert(s.offline && !s.html && g.offline && !g.html && s.removed === OFFLINE_WHY && !/block|ban|suspend/i.test(s.removed), "suspended: both are offline, without telling visitors why");
  const page = await post("get-site-html", { name: "shop" });
  assert(/This site is offline/.test(page.html) && !page.html.includes("<h1>Shop"), "visitors see that the site is offline");
  assert(/This game is offline/.test((await post("get-game-html", { name: "tag" })).html), "...and the game");
  const direct = await (await (await import(R("functions/published/%5Bkind%5D/%5Bname%5D.js"))).onRequestGet({ params: { kind: "site", name: "shop" }, env: { PUBLISHED_HTML: kv2 } })).text();
  assert(/This site is offline/.test(direct), "the page's other address is offline too");
  assert(/isn't taking messages/.test((await post("site-form", { site: "shop", fields: { name: "A" } })).error || ""), "its forms take no messages");
  let l = await lists();
  assert(l.out === "tag" && l.gallery === "blog", `the Arcade and the gallery leave them out (${l.out} | ${l.gallery})`);
  assert((await open("site", "blog")).html && (await open("game", "golf")).html, "nobody else's pages change");
  await applyGrant(kv2, "sus1", { blockedUntil: new Date(Date.now() - 1000).toISOString() });
  l = await lists();
  assert((await open("site", "shop")).html && l.out === "" && l.gallery === "shop,blog", "when the suspension is over, they're back by themselves");
  await applyGrant(kv2, "sus1", { banned: true, blockedUntil: null });
  assert((await open("site", "shop")).offline && JSON.parse(store.get(OFFLINE_KEY)).sus1 === "", "banned: offline with no end date");
  await applyGrant(kv2, "sus1", { banned: false });
  assert((await open("site", "shop")).html && !("sus1" in JSON.parse(store.get(OFFLINE_KEY))), "unbanned: online again");
  await applyGrant(kv2, "sus1", { removed: true, email: "sus@example.com" });
  assert((await open("game", "tag")).offline, "removed: offline");
  await forgetRemoved(kv2, { userId: "sus1", email: "sus@example.com" });
  assert(!("sus1" in JSON.parse(store.get(OFFLINE_KEY))), "deleting the account clears it from the list");
  await applyGrant(kv2, "sus1", { networkLimit: true, removed: false });
  assert(!("sus1" in JSON.parse(store.get(OFFLINE_KEY) || "{}")), "an account that's only on hold isn't on the list");
  // An admin is never blocked by mistake (the same rule as everywhere else).
  store.set("grant:boss1", JSON.stringify({ banned: true }));
  const row = { id: "boss1", entity: "User", data: JSON.stringify({ role: "admin" }) };
  useOwnDb({ prepare: () => ({ bind: () => ({ first: async () => row }) }) });
  const bossOff = await ownerOffline(kv2, "boss1");
  row.data = JSON.stringify({ role: "user" });
  assert(!bossOff && (await ownerOffline(kv2, "boss1")), "an admin's pages stay online, anyone else's with the same ban don't");
  useOwnDb(null);
}

// Monitor's "Take down all their pages": every page the account really owns goes offline, but
// not someone else's site it only wrote a copycat row for.
{
  const store2 = new Map();
  const kv2 = {
    get: async (k, t) => (store2.has(k) ? (t === "json" ? JSON.parse(store2.get(k).v) : store2.get(k).v) : null),
    getWithMetadata: async (k) => (store2.has(k) ? { value: store2.get(k).v, metadata: store2.get(k).m || null } : { value: null, metadata: null }),
    put: async (k, v, o) => store2.set(k, { v: String(v), m: o && o.metadata }),
    delete: async (k) => store2.delete(k),
    list: async () => ({ keys: [] }),
  };
  store2.set("site:scam1", { v: "<html>scam</html>", m: { owner: "bad1" } });
  store2.set("game:scamgame", { v: "<html>game</html>", m: { owner: "bad1" } });
  store2.set("site:legit", { v: "<html>legit</html>", m: { owner: "good1" } });
  const rows2 = {
    PublishedSite: [
      { id: "a", name: "scam1", created_by_id: "bad1", created_date: "2026-09-01" },
      { id: "b", name: "legit", created_by_id: "good1", created_date: "2026-08-01" },
      { id: "c", name: "legit", created_by_id: "bad1", created_date: "2026-09-02" },
    ],
    PublishedGame: [{ id: "d", name: "scamgame", created_by_id: "bad1", created_date: "2026-09-01" }],
  };
  let who = { id: "boss", role: "admin", email: "boss@example.com" };
  globalThis.fetch = async (url, opts = {}) => {
    const u = new URL(String(url));
    if (u.pathname.endsWith("/entities/User/me")) return new Response(JSON.stringify(who));
    const m = u.pathname.match(/\/entities\/(PublishedSite|PublishedGame)(?:\/(\w+))?$/);
    if (m) {
      if (opts.method === "PUT") return new Response(JSON.stringify({ id: m[2] }));
      const q = JSON.parse(u.searchParams.get("q") || "{}");
      return new Response(JSON.stringify(rows2[m[1]].filter((r) => Object.entries(q).every(([k, v]) => r[k] === v))));
    }
    return new Response("[]");
  };
  const admin = await import(R("functions/api/apps/6a8b5eb7787b8a4d6a18f662/functions/admin-reports.js"));
  const go = async () => {
    const request = new Request("https://x/", { method: "POST", headers: { authorization: "Bearer t", "content-type": "application/json" }, body: JSON.stringify({ action: "hide-owner", userId: "bad1" }) });
    const res = await admin.onRequestPost({ request, env: { PUBLISHED_HTML: kv2 } });
    return { status: res.status, data: await res.json() };
  };
  const r = await go();
  const names = (r.data.taken || []).map((t) => `${t.kind}:${t.name}`).sort().join(",");
  assert(r.status === 200 && names === "game:scamgame,site:scam1", `all of the account's own pages are taken down (${names})`);
  assert(store2.has("blocked:site:scam1") && store2.has("blocked:game:scamgame"), "and they're offline");
  assert(!store2.has("blocked:site:legit"), "someone else's site it wrote a copycat row for stays up");
  const log = JSON.parse(store2.get("adminlog").v);
  assert(log[0].what === "take-down-all" && log[0].details.count === 2, "it's in the admin log");
  who = { id: "u5", role: "user" };
  assert((await go()).status === 403, "only admins can do it");
}
