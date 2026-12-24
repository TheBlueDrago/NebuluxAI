// Under-13 sign-ups (owner + Vidish 2026-12-23). Nebulux AI and Nebulux Orbit are for people 13 and older.
// When the birthday someone enters is under 13, their account and its information are deleted
// (accountdelete.js) and only a scrambled record of the email address is kept here: a SHA-256
// fingerprint, never the address itself and never the birthday. It stops the same address from
// signing up again with a different birthday for 12 months, then it's deleted.
// Gmail ignores dots and anything after "+", so those count as one address (trials.js trialEmail).
import { trialEmail } from "./trials.js";

export const CHILD_BLOCK_DAYS = 365;
const DAY = 86400000;
export const CHILD_REMOVED_MESSAGE =
  "Nebulux AI is for people 13 and older, so this account and its information have been deleted. A parent or guardian can contact support@nebuluxai.com with any questions.";
// At sign-up the answer doesn't say why, so nobody can use it to learn that an address belonged to a child.
export const CHILD_SIGNUP_MESSAGE = "This email can't be used to sign up right now. If you think this is a mistake, contact support@nebuluxai.com.";

export async function childKey(email) {
  const e = trialEmail(email);
  if (!e) return "";
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("nebulux-child:" + e));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

let ready = null;
const ensure = (db) =>
  (ready ||= db
    .prepare("CREATE TABLE IF NOT EXISTS child_blocks (fp TEXT PRIMARY KEY, until INTEGER NOT NULL)")
    .run()
    .catch((e) => {
      ready = null;
      throw e;
    }));

// Remember the scrambled address for 12 months (a second removal starts the 12 months again).
export async function blockChild(db, email, now = Date.now()) {
  const fp = await childKey(email);
  if (!db || !fp) return false;
  await ensure(db);
  await db.prepare("INSERT OR REPLACE INTO child_blocks (fp, until) VALUES (?, ?)").bind(fp, now + CHILD_BLOCK_DAYS * DAY).run();
  return true;
}

// Deletes the records whose 12 months are over (also once a day, cleanup.js).
export async function expireChildBlocks(db, now = Date.now()) {
  await ensure(db);
  await db.prepare("DELETE FROM child_blocks WHERE until <= ?").bind(now).run();
}

// Is this address blocked from signing up? Records older than 12 months are deleted on the way.
export async function childBlocked(db, email, now = Date.now()) {
  const fp = await childKey(email);
  if (!db || !fp) return false;
  await ensure(db);
  await expireChildBlocks(db, now).catch(() => {});
  return !!(await db.prepare("SELECT 1 FROM child_blocks WHERE fp = ? AND until > ?").bind(fp, now).first());
}
