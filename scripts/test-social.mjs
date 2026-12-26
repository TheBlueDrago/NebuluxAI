// Friends, friend messages, leaderboards, comments and shared chats: what other people can see of an account before
// it has picked a username (cloudflare-lib/username.js), and what a suspended or banned account can't do any more
// (published.js refuseBlocked). In-memory SQLite stands in for D1 and a Map for KV. Nothing real is touched.
// Run: node scripts/test-social.mjs
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { useOwnDb } from "../cloudflare-lib/published.js";
import { create, update } from "../cloudflare-lib/db.js";
import { sha } from "../cloudflare-lib/auth.js";
import { chosenName, cleanDisplayName } from "../cloudflare-lib/username.js";
import { createKey } from "../cloudflare-lib/apikeys.js";

const FN = "../functions/api/apps/6a8b5eb7787b8a4d6a18f662/functions/";
const load = async (n) => (await import(FN + n + ".js")).onRequestPost;
const [social, reviews, board, share, browse, keys, myData] = await Promise.all(["social", "reviews", "game-board", "chat-share", "web-browse", "api-keys", "my-data"].map(load));

let failed = 0;
const assert = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) failed++; };
const DAY = 86400000;

const sq = new DatabaseSync(":memory:");
sq.exec(readFileSync(new URL("../db/schema.sql", import.meta.url), "utf8"));
const db = {
  prepare(q) {
    let args = [];
    const st = {
      bind: (...a) => ((args = a), st),
      first: async (col) => { const r = sq.prepare(q).get(...args); return r === undefined ? null : col ? r[col] : { ...r }; },
      all: async () => ({ results: sq.prepare(q).all(...args).map((r) => ({ ...r })) }),
      run: async () => ({ meta: { changes: sq.prepare(q).run(...args).changes } }),
    };
    return st;
  },
  batch: async (list) => { const out = []; for (const s of list) out.push(await s.run()); return out; },
};
const store = new Map();
const KV = {
  async get(k, type) { const v = store.get(k); if (v == null) return null; const t = typeof type === "string" ? type : type && type.type; return t === "json" ? JSON.parse(v) : v; },
  async getWithMetadata(k, type) { return { value: await KV.get(k, type), metadata: null }; },
  async put(k, v) { store.set(k, String(v)); },
  async delete(k) { store.delete(k); },
  async list({ prefix = "" } = {}) { return { keys: [...store.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true }; },
};
const env = { DB: db, PUBLISHED_HTML: KV };
useOwnDb(db);

const sys = { system: true };
const person = async (email, username, role = "user") => {
  const u = await create(db, "User", sys, { email, full_name: email.split("@")[0], role });
  const token = "nx_" + [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, "0")).join("");
  sq.prepare("INSERT INTO sessions (token_hash, user_id, expires) VALUES (?, ?, ?)").run(await sha(token), u.id, Date.now() + DAY);
  if (username) await update(db, "User", { id: u.id, role: "user" }, u.id, { full_name: username, name_set: true });
  return { id: u.id, email, token, code: u.id.replace(/[^a-z0-9]/gi, "").slice(-8).toUpperCase() };
};
const call = async (fn, who, body) => {
  const headers = { "content-type": "application/json", ...(who ? { authorization: "Bearer " + who.token } : {}) };
  const res = await fn({ request: new Request("https://nebuluxai.com/x", { method: "POST", headers, body: JSON.stringify(body) }), env, waitUntil: () => {} });
  return { status: res.status, body: await res.json() };
};

const ana = await person("ana.lopez2011@site.com", "StarFox"), ben = await person("ben.carter1999@site.com"), cy = await person("cy@site.com", "Moon Cat");

// ---- the name itself
assert(chosenName({ full_name: "ben.carter1999" }) === "" && chosenName({ full_name: "Moon Cat", name_set: true }) === "Moon Cat" && chosenName(null) === "", "a name counts once it's been chosen");
assert(cleanDisplayName(" a ").error && cleanDisplayName("Nebulux staff").error && cleanDisplayName("Zoë K.").name === "Zoë K.", "names are 2 to 30 letters, nothing official, any alphabet");

// ---- who's playing: usernames only
for (const p of [ana, ben, cy]) await call(social, p, { action: "playing", game: "fruit-seas" });
let r = await call(social, null, { action: "players", game: "fruit-seas" });
assert(r.body.players.length === 3 && r.body.players.includes("StarFox") && r.body.players.includes("Player") && !JSON.stringify(r.body).includes("ben"), "someone who hasn't picked a username shows as Player, not as the start of their email");
r = await call(social, null, { action: "playingCounts" });
assert(r.body.counts["fruit-seas"] === 3, "the player count needs no names");

// ---- adding friends
r = await call(social, ana, { action: "add", who: "ben.carter1999" });
assert(r.status === 404, "nobody can be found by the start of their email");
r = await call(social, ana, { action: "add", who: ben.code });
assert(r.body.asked === true, "their friend code works");
r = await call(social, ben, { action: "friends" });
assert(r.body.incoming.length === 1 && r.body.incoming[0].name === "StarFox", "they see who asked");
r = await call(social, ana, { action: "friends" });
assert(r.body.outgoing[0].name === "Player" && !JSON.stringify(r.body).includes("carter"), "the asker doesn't learn their real name");
r = await call(social, ana, { action: "send", to: ben.id, text: "hi there" });
assert(r.status === 403, "no messages before they've said yes");
await call(social, ben, { action: "accept", id: ana.id });
r = await call(social, ana, { action: "send", to: ben.id, text: "good game today" });
assert(r.body.ok === true, "friends can message each other");
r = await call(social, ana, { action: "add", who: "moon cat" });
assert(r.body.asked === true, "a chosen username works too, in any capitals");

// ---- the leaderboard
await call(board, ben, { action: "score", name: "sky-obby", board: "stage", score: 5 });
const names = [...store.entries()].filter(([k]) => k.startsWith("board:")).map(([, v]) => v).join(" ");
assert(names.includes('"Player"') && !names.includes("carter"), "a score shows as Player until a username is chosen");

// ---- suspended: nothing that reaches other people
r = await call(share, ben, { action: "create", kind: "chat", title: "Space facts", messages: [{ role: "user", content: "Why is Mars red?" }] });
const shared = r.body.id;
assert(!!shared && (await call(share, ana, { action: "view", id: shared })).status === 200, "a shared chat opens for people who are signed in");
r = await call(share, ana, { action: "view", id: shared });
assert(!("owner" in r.body) && !JSON.stringify(r.body).includes(ben.id), "and doesn't give away the sharer's account");
store.set(`grant:${ben.id}`, JSON.stringify({ blockedUntil: new Date(Date.now() + DAY).toISOString() }));
const no = async (fn, body, what) => { const x = await call(fn, ben, body); assert(x.status === 403 && x.body.blocked === true, what); };
await no(social, { action: "send", to: ana.id, text: "hello" }, "a suspended account can't message friends");
await no(social, { action: "add", who: cy.code }, "or ask for new friends");
await no(social, { action: "setAvatar", avatar: {} }, "or change its avatar");
await no(social, { action: "playing", game: "sky-obby" }, "or show up in a game's player list");
await no(reviews, { action: "comment", kind: "game", item: "sky-obby", text: "nice game" }, "or comment");
await no(reviews, { action: "rate", kind: "game", item: "sky-obby", stars: 1 }, "or rate");
await no(board, { action: "score", name: "sky-obby", board: "stage", score: 9 }, "or get on a leaderboard");
await no(share, { action: "create", kind: "chat", title: "x", messages: [{ role: "user", content: "x" }] }, "or share a chat");
await no(browse, { action: "search", q: "cats" }, "or use the Nebulux Browser");
await no(keys, { action: "create" }, "or make an API key");
assert((await call(social, ben, { action: "friends" })).status === 200 && (await call(social, ben, { action: "messages", with: ana.id })).body.messages.length === 1, "it can still look at its friends and messages");
assert((await call(share, ana, { action: "view", id: shared })).status === 404, "what it shared is offline for everyone else");
assert((await call(share, ben, { action: "view", id: shared })).status === 200, "but not for itself");
store.set(`grant:${ben.id}`, JSON.stringify({ blockedUntil: new Date(Date.now() - 1000).toISOString() }));
assert((await call(social, ben, { action: "send", to: ana.id, text: "hello again" })).body.ok === true && (await call(share, ana, { action: "view", id: shared })).status === 200, "when the suspension ends, everything works again");

// ---- "Download my data": all of your own, and nothing of anyone else's (cloudflare-lib/mydata.js)
await call(reviews, ana, { action: "comment", kind: "game", item: "sky-obby", text: "the lava stage is great" });
await call(reviews, ana, { action: "rate", kind: "game", item: "sky-obby", stars: 4 });
await call(reviews, cy, { action: "comment", kind: "game", item: "sky-obby", text: "mine is a secret opinion" });
await createKey(db, ana.id, "My bot");
sq.exec("CREATE TABLE IF NOT EXISTS user_ages (user_id TEXT PRIMARY KEY, birth TEXT NOT NULL, at INTEGER NOT NULL)");
sq.prepare("INSERT INTO user_ages (user_id, birth, at) VALUES (?, ?, ?)").run(ana.id, "2001-02-03", Date.now());
sq.exec("CREATE TABLE IF NOT EXISTS orbit_connections (user_id TEXT NOT NULL, provider TEXT NOT NULL, refresh TEXT NOT NULL, email TEXT, at INTEGER NOT NULL, PRIMARY KEY (user_id, provider))");
sq.prepare("INSERT INTO orbit_connections (user_id, provider, refresh, email, at) VALUES (?, 'google', 'TOP-SECRET-TOKEN', 'ana@gmail.com', ?)").run(ana.id, Date.now());
store.set("terms:" + ana.id, JSON.stringify({ version: "2026-12-25", at: "2026-12-25T10:00:00.000Z" }));
assert((await call(myData, null, {})).status === 401, "signed out: no data");
r = await call(myData, ana, { userId: cy.id });
const d = r.body.data || {}, text = JSON.stringify(d);
assert(r.status === 200 && !Object.values(d).some((v) => v && v.error), "every part loads, also the ones whose table doesn't exist yet");
assert(d.birthday === "2001-02-03" && d.userAgreement.acceptedVersion === "2026-12-25", "birthday and accepted agreement");
assert(d.friends.some((f) => f.name === "Player" && f.status === "friends") && d.friends.some((f) => f.name === "Moon Cat" && f.status === "you asked"), "friends, by the username they chose");
assert(d.friendMessages.length === 2 && d.friendMessages[0].from === "you" && d.friendMessages[0].text === "good game today" && d.friendMessages[1].from === "them", "messages with friends, both sides");
assert(d.comments.length === 1 && d.comments[0].text === "the lava stage is great" && d.ratings[0].stars === 4, "their own comments and ratings");
assert(d.connectedApps[0].app === "google" && d.connectedApps[0].account === "ana@gmail.com", "connected apps by name");
assert(d.api && d.api.keys.length === 1 && d.usageLimits.fiveHours.limit === 100000 && d.usageLimits.week.limit === 1000000, "API keys by name, and the usage limits");
assert(!/TOP-SECRET|secret opinion|carter1999|cy@site\.com/.test(text) && !text.includes(ben.id) && !text.includes(cy.id) && !/"hash"|"refresh"/.test(text), "no tokens or key codes, and nothing of anyone else's");

console.log(failed ? `\n${failed} failed` : "\nall social checks passed");
process.exit(failed ? 1 : 0);
