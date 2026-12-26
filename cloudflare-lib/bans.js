// Is this account banned or blocked? Admins ban or block people with admin-grant, which writes
// the KV "grant:<user id>" record (only admins can), and the server copies it onto the account's User
// row (db.js mirrorGrant). The row only ever adds a block here, so one can't be lifted by a row alone,
// and the block still holds if KV can't be read. No imports, so any function can use it without an
// import cycle.
export function blockedBy(user, grant, now = new Date()) {
  const until = (v) => !!(v && new Date(v) > now);
  return (
    user.banned === true ||
    user.removed === true ||
    user.networkLimit === true ||
    until(user.blockedUntil) ||
    !!(grant && (grant.banned === true || grant.removed === true || grant.networkLimit === true || until(grant.blockedUntil)))
  );
}

// Signed up but never typed the code emailed to them. Only an explicit false counts (accounts
// from Google, or without the field, aren't held back); admins are never held back.
export const unverified = (user) => !!user && user.role !== "admin" && user.is_verified === false;

// An admin removed an account with this email: new accounts with it are blocked too, for 12 months (Vidish
// 2026-12-23; the Terms and Privacy Policy say so). The removed account itself is kept that long as well, so it
// can be restored; then cleanup.js deletes it. The key ends by itself (credits.js applyGrant sets the time).
export const REMOVED_DAYS = 365;
export const removedEmailKey = (email) => `removed-email:${String(email || "").trim().toLowerCase()}`;
export async function emailRemoved(kv, email) {
  if (!kv || !email) return false;
  try {
    return (await kv.get(removedEmailKey(email))) != null;
  } catch {
    return false;
  }
}

// Accounts whose websites and games are offline: suspended, banned or removed (the Terms, "Suspension and
// removal"). applyGrant (credits.js) keeps this one list, { <account id>: "<until>", or "" with no end }, so the
// Arcade and the gallery can leave their pages out with a single read. Whether one page may be served is decided
// from the account's own grant (pagesource.js ownerOffline).
export const OFFLINE_KEY = "offline-owners";
export async function noteOffline(kv, userId, grant, now = new Date()) {
  const { banned, removed, blockedUntil } = grant || {};
  const list = (await kv.get(OFFLINE_KEY, "json").catch(() => null)) || {};
  const want = blockedBy({}, { banned, removed, blockedUntil }, now) ? (banned || removed ? "" : blockedUntil) : undefined;
  if (list[userId] === want) return;
  if (want === undefined) delete list[userId];
  else list[userId] = want;
  await kv.put(OFFLINE_KEY, JSON.stringify(list));
}
export async function offlineOwners(kv, now = new Date()) {
  const list = (kv && (await kv.get(OFFLINE_KEY, "json").catch(() => null))) || {};
  return new Set(Object.keys(list).filter((id) => !list[id] || new Date(list[id]) > now));
}

// Takes an account off the removed list (Monitor → Removed accounts), the on-hold list and the blocked emails:
// when the account itself is deleted, or its 12 months are over.
export async function forgetRemoved(kv, { userId, email }) {
  if (!kv) return;
  if (email && (await emailRemoved(kv, email))) await kv.delete(removedEmailKey(email));
  await noteOffline(kv, userId, null);
  for (const key of ["removed-users", "net-held"]) {
    const list = await kv.get(key, "json").catch(() => null);
    if (Array.isArray(list) && list.some((r) => r.userId === userId)) await kv.put(key, JSON.stringify(list.filter((r) => r.userId !== userId)));
  }
}

// Admins are never blocked (so a mistake can't lock the owner out).
export async function accountBlocked(kv, user) {
  if (!user || user.role === "admin") return false;
  if (unverified(user)) return true;
  let grant = null;
  try {
    grant = kv ? await kv.get(`grant:${user.id}`, "json") : null;
  } catch {
    grant = null;
  }
  return blockedBy(user, grant) || (await emailRemoved(kv, user.email));
}

export const UNVERIFIED_MESSAGE = "Confirm your email first: enter the code we emailed you.";
export const BLOCKED_MESSAGE ="Your account has been blocked, so it can't do that right now. If you think this is a mistake, contact us.";
