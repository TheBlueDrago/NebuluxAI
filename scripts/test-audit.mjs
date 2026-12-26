// Offline test for the admin log (cloudflare-lib/audit.js) and that the admin endpoints
// write to it, with Base44 (fetch) and the KV namespace faked. Run: node scripts/test-audit.mjs
const R = new URL("../", import.meta.url).pathname;
const assert = (c, m) => {
  if (!c) {
    console.error("FAIL", m);
    process.exitCode = 1;
  } else console.log("ok", m);
};
const store = new Map();
const kv = {
  get: async (k, t) => (store.has(k) ? (t === "json" ? JSON.parse(store.get(k)) : store.get(k)) : null),
  put: async (k, v) => store.set(k, String(v)),
  delete: async (k) => store.delete(k),
  list: async () => ({ keys: [] }),
};
let me = { id: "admin1", email: "boss@example.com", role: "admin" };
globalThis.fetch = async (url) => {
  const p = new URL(String(url)).pathname;
  let body = [];
  if (p.endsWith("/entities/User/me")) body = me;
  else if (/\/entities\/User\/[^/]+$/.test(p)) body = { id: p.split("/").pop(), email: "kid@example.com" };
  return new Response(JSON.stringify(body), { status: 200 });
};
// D1: only the limits are read and reset here (test-credit-session.mjs checks what that does).
const ran = [];
const st = (q, a = []) => ({ bind: (...b) => st(q, b), first: async () => null, all: async () => ({ results: [] }), run: async () => (ran.push([q, a]), { meta: { changes: 1 } }) });
const db = { prepare: (q) => st(q) };
const resets = () => ran.filter(([q]) => /SET s_start = 0, s_used = 0, w_used = 0 WHERE/.test(q)).map(([, a]) => a[0]);
const A = await import(R + "cloudflare-lib/audit.js");
const F = R + "functions/api/apps/6a8b5eb7787b8a4d6a18f662/functions/";
const call = async (name, body) => {
  const mod = await import(F + name + ".js");
  const request = new Request("https://x/", { method: "POST", headers: { authorization: "Bearer t", "content-type": "application/json" }, body: JSON.stringify(body) });
  const res = await (mod.onRequestPost || mod.onRequest)({ request, env: { PUBLISHED_HTML: kv, DB: db } });
  return { status: res.status, data: await res.json() };
};

await A.logAdmin(kv, me, "test", { a: 1 });
let log = await A.readAdminLog(kv);
assert(log.length === 1 && log[0].by === "boss@example.com" && log[0].what === "test" && log[0].at, "an entry records who, what and when");

await call("admin-grant", { grants: [{ userId: "u7", plan: "pro", banned: true }] });
await call("admin-credits", { userId: "u7", action: "reset" });
store.set("promos", "[]");
await call("manage-promos", { action: "create", code: "half", kind: "discount", pct: 50, target: "plans" });
log = await A.readAdminLog(kv);
assert(log[0].what === "promo-create" && log[0].details.pct === 50, "creating a promo code is logged");
assert(log[1].what === "limits-reset" && log[1].details.userId === "u7" && log[1].details.email === "kid@example.com" && resets().join() === "u7", "resetting someone's limits works and is logged");
assert(log[2].what === "grant" && log[2].details.plan === "pro" && log[2].details.banned === true, "plan and ban changes are logged");

// Monitor's change lands on the account's own row in the same request (Nebulux Orbit and signing in read it there),
// with a real SQLite database: a suspension, lifting it, a ban, and a plan with an end date.
{
  const { DatabaseSync } = await import("node:sqlite");
  const { readFileSync } = await import("node:fs");
  const sql = new DatabaseSync(":memory:");
  sql.exec(readFileSync(new URL("../db/schema.sql", import.meta.url), "utf8"));
  const wrap = (q, a = []) => ({ bind: (...b) => wrap(q, b), first: async () => sql.prepare(q).get(...a) ?? null, all: async () => ({ results: sql.prepare(q).all(...a) }), run: async () => ({ meta: { changes: sql.prepare(q).run(...a).changes } }) });
  sql.prepare("INSERT INTO rows (entity, id, created_by_id, created_date, updated_date, data) VALUES ('User', 'u9', NULL, 'x', 'x', ?)").run(JSON.stringify({ email: "nine@example.com", full_name: "Nine", role: "user", theme: "dark" }));
  const row = () => JSON.parse(sql.prepare("SELECT data FROM rows WHERE id = 'u9'").get().data);
  const mod = await import(F + "admin-grant.js");
  const grant = async (g) => (await mod.onRequestPost({ request: new Request("https://x/", { method: "POST", headers: { authorization: "Bearer t", "content-type": "application/json" }, body: JSON.stringify({ grants: [{ userId: "u9", ...g }] }) }), env: { PUBLISHED_HTML: kv, DB: { prepare: (q) => wrap(q) } } })).status;
  const later = new Date(Date.now() + 86400000).toISOString();
  assert((await grant({ banned: false, blockedUntil: later })) === 200 && row().blockedUntil === later && row().banned === false, "a suspension is written on the account's row by the server");
  assert((await grant({ banned: false, blockedUntil: null })) === 200 && !("blockedUntil" in row()), "lifting it takes it off the row");
  assert((await grant({ banned: true, blockedUntil: null, removed: true, email: "nine@example.com" })) === 200 && row().banned === true && row().removed === true, "a removed account is marked on its row");
  assert((await grant({ banned: false, blockedUntil: null, removed: false, email: "nine@example.com" })) === 200 && row().banned === false && row().removed === false, "restoring it clears both");
  assert((await grant({ plan: "pro", planExpiresAt: later, role: "admin", full_name: "Hacked" })) === 200 && row().plan === "pro" && row().planExpiresAt === later, "a plan is written on the row too");
  assert(row().role === "user" && row().full_name === "Nine" && row().theme === "dark" && row().email === "nine@example.com", "nothing else on the row changes");
  // The accounts-per-network hold is on the row too, lifting a ban clears it, and nobody can clear it themselves.
  const D = await import(R + "cloudflare-lib/db.js");
  const DBX = { prepare: (q) => wrap(q) }, nine = { id: "u9", role: "user", email: "nine@example.com" };
  await D.mirrorGrant(DBX, "u9", { networkLimit: true });
  assert(row().networkLimit === true, "a hold (too many accounts on one network) is on the row");
  await D.update(DBX, "User", nine, "u9", { networkLimit: false, seats: 50, endTrial: null, banned: false, removed: false, theme: "light" });
  assert(row().networkLimit === true && !("seats" in row()) && row().theme === "light", "people can't lift it by editing their own account");
  assert((await grant({ banned: false, blockedUntil: null })) === 200 && !("networkLimit" in row()), "Unblock in Monitor lifts it");
  // "I don't agree" to the user agreement: the row says removed, so Nebulux Orbit is closed too.
  const before = me;
  me = nine;
  const T = await import(F + "accept-terms.js");
  const res = await T.onRequestPost({ request: new Request("https://x/", { method: "POST", headers: { authorization: "Bearer t", "content-type": "application/json" }, body: JSON.stringify({ action: "decline", confirmed: true }) }), env: { PUBLISHED_HTML: kv, DB: DBX } });
  me = before;
  assert(res.status === 200 && (await res.json()).removed === true && row().removed === true, "declining the agreement marks the row as removed");
  const page = readFileSync(new URL("../src/pages/Monitor.jsx", import.meta.url), "utf8");
  assert(!/entities\.User\.update/.test(page), "Monitor doesn't write the row from the browser any more");
}

// Every action the server logs has words in Monitor's Admin log, not a raw name.
{
  const { readFileSync, readdirSync } = await import("node:fs");
  const dir = new URL("../functions/api/apps/6a8b5eb7787b8a4d6a18f662/functions/", import.meta.url);
  const names = new Set();
  for (const f of readdirSync(dir)) for (const line of readFileSync(new URL(f, dir), "utf8").split("\n")) {
    const at = line.indexOf("logAdmin(");
    if (at >= 0) for (const m of line.slice(at).split("{")[0].matchAll(/"([a-z]+(?:-[a-z]+)+|grant|restore)"/g)) names.add(m[1]);
  }
  const src = readFileSync(new URL("../src/components/monitor/AdminLog.jsx", import.meta.url), "utf8");
  const missing = [...names].filter((n) => !src.includes(`case "${n}":`));
  assert(names.size >= 14 && !missing.length, `Admin log has words for all ${names.size} actions${missing.length ? ", missing: " + missing.join(", ") : ""}`);
}

// Where each action came from, so one from an unexpected country stands out.
{
  const at = (h, extra = {}) => new Request("https://x/", { method: "POST", headers: { "cf-ipcountry": h }, ...extra });
  const req = at("US");
  Object.defineProperty(req, "cf", { value: { city: "Dallas", country: "US" } });
  await A.logAdmin(kv, me, "placed", {}, req);
  const top = (await A.readAdminLog(kv))[0];
  assert(top.country === "US" && top.from === "Dallas, US", "an entry records where the admin was");
  await A.logAdmin(kv, me, "no-request", {});
  const plain = (await A.readAdminLog(kv))[0];
  assert(!("country" in plain) && !("from" in plain), "without a request nothing is guessed");
  assert(A.placeOf({ headers: { get: () => { throw new Error("x"); } } }).country === "", "a broken request doesn't throw");
  const now = Date.parse("2026-09-24T12:00:00Z");
  const e = (country, daysAgo) => ({ at: new Date(now - daysAgo * 86400000).toISOString(), country });
  assert(A.adminCountries([e("US", 1), e("US", 2), {}, e("XX", 1)], 30, now).join() === "US", "one country (unknown ones ignored)");
  assert(A.adminCountries([e("RU", 1), e("US", 3)], 30, now).join() === "RU,US", "two countries, most recent first");
  assert(A.adminCountries([e("US", 1), e("RU", 45)], 30, now).join() === "US", "older than 30 days doesn't count");
  await call("admin-credits", { userId: "u7", action: "reset" });
  assert((await A.readAdminLog(kv))[0].what === "limits-reset", "admin endpoints still log with the request passed in");
  const seen = (await A.readAdminLog(kv)).length, got = await call("admin-credits", { userId: "u7", action: "get" });
  assert(got.status === 200 && got.data.credits.limits.session.limit === 100000 && !("usageCredits" in got.data.credits) && (await A.readAdminLog(kv)).length === seen, "looking at someone's limits shows both limits and isn't a change");
  assert((await call("admin-credits", { userId: "u7", action: "adjust", tier: "ai", delta: 5 })).status === 400, "the old credit buttons are gone (they did nothing for the person)");
}

// Non-admins can't read it or add to it
me = { id: "u9", email: "kid@example.com", role: "user" };
const r = await call("admin-log", {});
assert(r.status === 403, "only admins can read the admin log");
const before = (await A.readAdminLog(kv)).length;
const was = resets().length;
assert((await call("admin-credits", { userId: "u9", action: "reset" })).status === 403 && (await call("admin-credits", { userId: "u7", action: "get" })).status === 403, "nobody but an admin can reset limits or look at someone's");
assert((await A.readAdminLog(kv)).length === before && resets().length === was, "a refused non-admin call changes and writes nothing");

// Capped, and a broken store never throws
for (let i = 0; i < 320; i++) await A.logAdmin(kv, { email: "x" }, "n", {});
assert((await A.readAdminLog(kv)).length === 300, "the log keeps the newest 300");
await A.logAdmin({ get: async () => { throw new Error("down"); }, put: async () => { throw new Error("down"); } }, me, "x");
assert(true, "a failed log write doesn't throw");
