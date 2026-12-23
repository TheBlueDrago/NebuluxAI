// Deleting an account and what belongs to it, in one place (owner + Vidish 2026-12-23). Used by
// Profile → Delete account (delete-account.js), by an under-13 birthday (age.js, Nebulux Orbit through
// functions/v1/orbit-child.js) and by Monitor when a parent or guardian asks (admin-grant.js).
// What goes:
// - the account, its sign-in and every signed-in device (db.js remove);
// - its published websites and games (records, stored pages, gallery spots) and its drafts;
// - its chats and shared chats, avatar, friends and messages, wallet, game saves, leaderboard places,
//   ratings and comments, usage records and plan records (bonus, grant, welcome);
// - its birthday (user_ages, orbit_ages): a birthday is never kept after its account is deleted;
// - its Nebulux Orbit data, connected apps, WhatsApp link and API keys;
// - its Enterprise application (the organization's details), if it sent one.
// What stays: a page an admin took down keeps its stored HTML as a record of the take-down
// (reports.js), payment and promo-code records, and the free-week record (trials.js: a scrambled
// code, not the address). Nothing here keeps the email address.
import { query, remove, getRow } from "./db.js";
import { kvKey, ENTITY, ownerOf } from "./published.js";
import { isBlocked } from "./reports.js";
import { setShowcase } from "./showcase.js";
import { forgetReviewer } from "./reviews.js";
import { removeFromBoards } from "../functions/api/apps/6a8b5eb7787b8a4d6a18f662/functions/game-board.js";
import { removeApplicationOf } from "./enterprise.js";

const SYSTEM = { system: true };

// Tables with one or more rows per account, by the column that holds the account's id.
export const ACCOUNT_TABLES = [
  ["chats", "user_id"], ["chat_shares", "owner_id"], ["share_views", "viewer_id"], ["avatars", "user_id"], ["presence", "user_id"],
  ["wallets", "user_id"], ["user_ages", "user_id"], ["orbit_ages", "user_id"], ["known_devices", "user_id"],
  ["session_work", "user_id"], ["token_pool", "user_id"], ["usage_credits", "user_id"], ["comment_reports", "user_id"],
  ["orbit_data", "user_id"], ["orbit_due", "user_id"], ["orbit_inbox", "user_id"], ["orbit_jobs", "user_id"],
  ["orbit_prefs", "user_id"], ["orbit_push", "user_id"], ["orbit_session_work", "user_id"], ["orbit_states", "user_id"],
  ["orbit_terms", "user_id"], ["orbit_tokens", "user_id"], ["orbit_usage", "user_id"], ["orbit_wallets", "user_id"],
  ["orbit_codes", "user_id"], ["orbit_api_keys", "user_id"], ["orbit_feedback", "user_id"], ["orbit_connections", "user_id"],
  ["whatsapp_links", "user_id"], ["api_keys", "user_id"], ["api_account", "user_id"], ["api_balance", "user_id"],
];
export const ACCOUNT_KV = (uid) => [`bonus:${uid}`, `grant:${uid}`, `welcome:${uid}`, `draft:${uid}`, `sitedraft:${uid}`];
export const ACCOUNT_KV_PREFIXES = (uid) => [`gamesave:${uid}:`, `usage:${uid}:`];

const run = (db, sql, ...args) => db.prepare(sql).bind(...args).run().catch(() => null);

// Their websites and games: the records, and the stored page and gallery spot when the name is really
// theirs (a row written with someone else's site name mustn't erase that site). -> { site, game }
export async function deletePublished(db, kv, uid) {
  const done = { site: 0, game: 0 };
  for (const kind of ["site", "game"]) {
    const mine = (await query(db, ENTITY[kind], SYSTEM, { q: { created_by_id: uid } })).filter((r) => r.created_by_id === uid);
    for (const rec of mine) {
      const name = String(rec.name || "").toLowerCase();
      const sameName = name ? await query(db, ENTITY[kind], SYSTEM, { q: { name: rec.name } }) : [];
      const owned = !!(kv && name) && (await ownerOf(null, kv, kind, name, sameName)) === uid;
      await remove(db, ENTITY[kind], SYSTEM, rec.id);
      if (owned && !(await isBlocked(kv, kind, name))) await kv.delete(kvKey(kind, name)).catch(() => {});
      if (owned && kind === "site") await setShowcase(kv, name, null).catch(() => {});
      done[kind]++;
    }
  }
  return done;
}

// -> { ok, sites, games }. `user` is the account's User row (or at least { id, email }).
export async function deleteAccountData(env, user) {
  const db = env.DB;
  const kv = env.PUBLISHED_HTML;
  const uid = String((user && user.id) || "");
  if (!db || !uid) throw new Error("No account to delete.");
  const email = String(user.email || "").trim().toLowerCase();
  const made = await deletePublished(db, kv, uid);
  for (const [table, col] of ACCOUNT_TABLES) await run(db, `DELETE FROM ${table} WHERE ${col} = ?`, uid);
  await run(db, "DELETE FROM dms WHERE a = ?1 OR b = ?1", uid);
  await run(db, "DELETE FROM friends WHERE a = ?1 OR b = ?1", uid);
  await run(db, "UPDATE error_log SET user_id = NULL WHERE user_id = ?", uid);
  await run(db, "DELETE FROM rows WHERE entity IN ('AiActivity', 'GameDraft') AND (created_by_id = ?1 OR json_extract(data, '$.userId') = ?1)", uid);
  if (email) await run(db, "DELETE FROM codes WHERE email = ?", email);
  await forgetReviewer(db, uid).catch(() => {});
  if (kv) {
    for (const key of ACCOUNT_KV(uid)) await kv.delete(key).catch(() => {});
    for (const prefix of ACCOUNT_KV_PREFIXES(uid)) {
      const list = await kv.list({ prefix }).catch(() => null);
      for (const k of (list && list.keys) || []) await kv.delete(k.name).catch(() => {});
    }
    await removeFromBoards(kv, uid).catch(() => {});
    await removeApplicationOf(kv, uid).catch(() => {});
  }
  // Last, the account itself with its sign-in and signed-in devices.
  if (await getRow(db, "User", uid)) await remove(db, "User", SYSTEM, uid);
  await run(db, "DELETE FROM logins WHERE user_id = ?", uid);
  await run(db, "DELETE FROM sessions WHERE user_id = ?", uid);
  return { ok: true, sites: made.site, games: made.game };
}
