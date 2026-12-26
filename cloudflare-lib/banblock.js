// Deleting an account doesn't lift a suspension or a ban. When someone suspended or banned deletes their account,
// everything about them is deleted as usual (accountdelete.js) and only a scrambled code of the email address stays
// here: a SHA-256 fingerprint, never the address itself. It keeps that address from signing up again until the
// suspension ends, or for 12 months after a ban, and is then deleted (cleanup.js). The Privacy Policy, "Keeping and
// deleting your information", says so. An admin can lift it sooner by typing the address (Monitor, admin-grant.js).
// Gmail ignores dots and anything after "+", so those count as one address (trials.js trialEmail).
import { trialEmail } from "./trials.js";

export const BAN_BLOCK_DAYS = 365;
const DAY = 86400000;

async function banKey(email) {
  const e = trialEmail(email);
  if (!e) return "";
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("nebulux-ban:" + e));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

let ready = null;
const ensure = (db) =>
  (ready ||= db
    .prepare("CREATE TABLE IF NOT EXISTS ban_blocks (fp TEXT PRIMARY KEY, until INTEGER NOT NULL)")
    .run()
    .catch((e) => {
      ready = null;
      throw e;
    }));

// Until when an account that's being deleted stays blocked: the end of its suspension, 12 months for a ban, 0 when it
// isn't blocked. (An account on hold because of its network's sign-up limit did nothing wrong, so that's 0 too.)
export function banUntil(user, grant, now = Date.now()) {
  const u = user || {}, g = grant || {};
  if (u.role === "admin") return 0;
  if (u.banned === true || g.banned === true || u.removed === true || g.removed === true) return now + BAN_BLOCK_DAYS * DAY;
  const until = Math.max(Date.parse(u.blockedUntil || "") || 0, Date.parse(g.blockedUntil || "") || 0);
  return until > now ? until : 0;
}

// Remember the scrambled address until then (an earlier record never gets shorter).
export async function keepBan(db, email, until) {
  const fp = await banKey(email);
  if (!db || !fp || !(until > 0)) return false;
  await ensure(db);
  await db
    .prepare("INSERT INTO ban_blocks (fp, until) VALUES (?, ?) ON CONFLICT (fp) DO UPDATE SET until = max(until, excluded.until)")
    .bind(fp, Math.floor(until))
    .run();
  return true;
}

// Is this address kept from signing up?
export async function banKept(db, email, now = Date.now()) {
  const fp = await banKey(email);
  if (!db || !fp) return false;
  await ensure(db);
  return !!(await db.prepare("SELECT 1 FROM ban_blocks WHERE fp = ? AND until > ?").bind(fp, now).first());
}

// Monitor: let this address sign up again. -> was it blocked?
export async function liftBan(db, email) {
  const fp = await banKey(email);
  if (!db || !fp) return false;
  await ensure(db);
  const r = await db.prepare("DELETE FROM ban_blocks WHERE fp = ?").bind(fp).run();
  return !!(r && r.meta && r.meta.changes);
}

// Deletes the codes whose time is over (once a day, cleanup.js).
export async function expireBans(db, now = Date.now()) {
  await ensure(db);
  await db.prepare("DELETE FROM ban_blocks WHERE until <= ?").bind(now).run();
}
