// Offline test for unconfirmed emails and removed accounts (cloudflare-lib/bans.js), next to
// test-bans.mjs (bans and blocks). Run: node scripts/test-removal.mjs
import { readFileSync } from "node:fs";
import { blockedBy, unverified, accountBlocked, emailRemoved, removedEmailKey, forgetRemoved, REMOVED_DAYS } from "../cloudflare-lib/bans.js";
import { applyGrant } from "../cloudflare-lib/credits.js";

let failed = 0;
const assert = (c, m) => {
  console.log((c ? "ok " : "FAIL ") + m);
  if (!c) failed++;
};
const kvOf = () => {
  const m = new Map(), ends = new Map();
  return {
    m,
    ends, // how long each key lasts, in seconds (undefined: for good)
    get: async (k, type) => (m.has(k) ? (type === "json" ? JSON.parse(m.get(k)) : m.get(k)) : null),
    put: async (k, v, o) => (m.set(k, v), void ends.set(k, o && o.expirationTtl)),
    delete: async (k) => void m.delete(k),
  };
};

const person = { id: "u1", email: "Hi@Example.com", role: "user", is_verified: true };
assert(!blockedBy(person, null), "a normal account isn't blocked");
assert(blockedBy(person, { banned: true }) && blockedBy(person, { removed: true }), "banned and removed accounts are blocked");
assert(unverified({ ...person, is_verified: false }), "an account that never entered its email code is held back");
assert(!unverified({ ...person, is_verified: undefined }) && !unverified({ ...person, is_verified: false, role: "admin" }), "no flag (Google, older accounts) or an admin is never held back");

const kv = kvOf();
assert(await accountBlocked(kv, { ...person, is_verified: false }), "the server refuses an unconfirmed account");
assert(!(await accountBlocked(kv, person)), "and lets a confirmed one through");

// Remove: blocked, email blocked for 12 months (any capitalisation, new accounts too), listed for Monitor.
await applyGrant(kv, "u1", { banned: true, blockedUntil: null, removed: true, email: "Hi@Example.com" });
assert(await emailRemoved(kv, "hi@example.com"), "the removed email is blocked");
assert(REMOVED_DAYS === 365 && kv.ends.get(removedEmailKey("hi@example.com")) === 365 * 86400, "the block on the email ends by itself after 12 months");
assert(await accountBlocked(kv, { id: "u2", email: " HI@example.COM ", role: "user", is_verified: true }), "a new account with the same email is blocked too");
assert(await accountBlocked(kv, person), "the removed account itself is blocked");
assert(!(await accountBlocked(kv, { id: "admin1", email: "hi@example.com", role: "admin" })), "an admin is never locked out, even by mistake");
const list = JSON.parse(kv.m.get("removed-users"));
assert(list.length === 1 && list[0].userId === "u1" && list[0].email === "Hi@Example.com", "Monitor's removed list has the account");
await applyGrant(kv, "u1", { banned: true, removed: true, email: "Hi@Example.com" });
assert(JSON.parse(kv.m.get("removed-users")).length === 1, "removing twice doesn't list it twice");

// Restore lifts all of it.
await applyGrant(kv, "u1", { banned: false, blockedUntil: null, removed: false, email: "Hi@Example.com" });
assert(!(await emailRemoved(kv, "hi@example.com")) && !kv.m.has(removedEmailKey("hi@example.com")), "restoring unblocks the email");
assert(!(await accountBlocked(kv, person)), "and the account");
assert(JSON.parse(kv.m.get("removed-users")).length === 0, "and takes it off the removed list");

// The account itself is deleted (its 12 months are over, or it's deleted sooner): nothing about it stays on the lists.
await applyGrant(kv, "u1", { banned: true, removed: true, email: "Hi@Example.com" });
await applyGrant(kv, "u9", { banned: true, removed: true, email: "other@example.com" });
kv.m.set("net-held", JSON.stringify([{ userId: "u1", email: "hi@example.com" }, { userId: "u8", email: "x@example.com" }]));
await forgetRemoved(kv, { userId: "u1", email: "HI@example.com" });
assert(!(await emailRemoved(kv, "hi@example.com")) && !kv.m.get("removed-users").includes("u1") && !kv.m.get("net-held").includes("u1"), "a deleted account comes off the blocked emails, the removed list and the on-hold list");
assert((await emailRemoved(kv, "other@example.com")) && kv.m.get("removed-users").includes("u9") && kv.m.get("net-held").includes("u8"), "other accounts stay on them");

// The words: Terms, Privacy Policy, the agreement and Monitor all say 12 months.
{
  const read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8").replace(/\s+/g, " ");
  const legal = read("src/pages/Legal.jsx");
  assert(legal.split("can't be used to sign in or to make a new account again for 12 months, unless we restore it. After 12 months").length === 3, "the Terms say 12 months in both places (declining, and Removed)");
  assert(/we keep the account, and its email address on a blocked list, for 12 months/.test(legal) && /After 12 months we delete the account, everything in it and its place on the blocked list\./.test(legal), "the Privacy Policy says it too");
  assert(/with this email address for 12 months/.test(read("src/components/TermsGate.jsx")), "the agreement says so before someone declines");
  const mon = read("src/components/monitor/UserActions.jsx");
  assert(!/banned forever/.test(mon) && /for 12 months/.test(mon), "Monitor doesn't say forever any more");
}

if (failed) {
  console.log(`\n${failed} failed`);
  process.exit(1);
}
