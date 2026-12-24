// One free Pro week per person (owner 2026-12-21). When a new account is made, its email address is
// written here in a scrambled form (a SHA-256 fingerprint, never the address itself). If that address
// already had a trial (for example an account that was deleted and made again), the new account gets
// noTrial and starts on Free. Gmail ignores dots and anything after "+", so those count as one address.
// The fingerprint is kept while that account is open and for 12 months after it's deleted, then it's deleted
// too (Vidish 2026-12-23; the Terms and Privacy Policy say so). cleanup.js does the deleting.
import { update } from "./db.js";

export function trialEmail(email) {
  let [local, domain] = String(email || "").trim().toLowerCase().split("@");
  if (!local || !domain) return "";
  local = local.split("+")[0];
  if (domain === "googlemail.com") domain = "gmail.com";
  if (domain === "gmail.com") local = local.replace(/\./g, "");
  return `${local}@${domain}`;
}

async function fingerprint(email) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("nebulux-trial:" + trialEmail(email)));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export const TRIAL_KEEP_DAYS = 365;
const KEEP = TRIAL_KEEP_DAYS * 86400000;

let ready = false;
async function ensure(db) {
  if (ready) return;
  // gone_at: when that account was deleted (milliseconds), or null while it's open.
  await db.prepare("CREATE TABLE IF NOT EXISTS trial_used (email_key TEXT PRIMARY KEY, user_id TEXT NOT NULL, at TEXT NOT NULL, gone_at INTEGER)").run();
  // The table from before the 12 months doesn't have it yet.
  const cols = (await db.prepare("PRAGMA table_info(trial_used)").all()).results || [];
  if (!cols.some((c) => c.name === "gone_at")) await db.prepare("ALTER TABLE trial_used ADD COLUMN gone_at INTEGER").run();
  ready = true;
}

// -> true when this account gets the free week, false when the address already had one.
export async function claimTrial(db, email, userId, now = Date.now()) {
  if (!db || !trialEmail(email) || !userId) return false;
  await ensure(db);
  const key = await fingerprint(email);
  await db.prepare("DELETE FROM trial_used WHERE email_key = ? AND gone_at <= ?").bind(key, now - KEEP).run();
  await db.prepare("INSERT OR IGNORE INTO trial_used (email_key, user_id, at) VALUES (?, ?, ?)").bind(key, userId, new Date().toISOString()).run();
  const row = await db.prepare("SELECT user_id FROM trial_used WHERE email_key = ?").bind(key).first();
  if (row && row.user_id === userId) return true;
  await update(db, "User", { system: true }, userId, { noTrial: true });
  return false;
}

// The account that had the free week was deleted (accountdelete.js): its 12 months start now.
export async function trialAccountGone(db, userId, now = Date.now()) {
  if (!db || !userId) return;
  await ensure(db);
  await db.prepare("UPDATE trial_used SET gone_at = ? WHERE user_id = ? AND gone_at IS NULL").bind(now, userId).run();
}

// Deletes the fingerprints whose 12 months are over (cleanup.js, once a day). One whose account is gone
// without a date here (deleted some other way) starts its 12 months now.
export async function expireTrials(db, now = Date.now()) {
  await ensure(db);
  await db.prepare("UPDATE trial_used SET gone_at = ? WHERE gone_at IS NULL AND user_id NOT IN (SELECT id FROM rows WHERE entity = 'User')").bind(now).run();
  await db.prepare("DELETE FROM trial_used WHERE gone_at <= ?").bind(now - KEEP).run();
}
