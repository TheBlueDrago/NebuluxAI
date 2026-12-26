// Deletes what the Terms and Privacy Policy say we only keep for a while (Vidish 2026-12-23), once a day:
// - accounts we removed (or that said "I don't agree"), 12 months later: the account and its information are
//   deleted (accountdelete.js) and its email address comes off the blocked list (bans.js REMOVED_DAYS);
// - the scrambled code that remembers a free week, 12 months after its account was deleted (trials.js);
// - the scrambled code of an under-13 sign-up, after 12 months (childblock.js);
// - the scrambled code of an account deleted while it was suspended or banned, when that ends (banblock.js);
// - signed-in devices and emailed codes that have expired (auth.js).
// Cloudflare Pages has no timer, so functions/_middleware.js calls this with every request: it looks at the
// clock at most once an hour on each copy of the server, and only the first call of the day does the work.
import { getRow } from "./db.js";
import { REMOVED_DAYS, forgetRemoved } from "./bans.js";
import { expireTrials } from "./trials.js";
import { expireChildBlocks } from "./childblock.js";
import { expireBans } from "./banblock.js";
import { deleteAccountData } from "./accountdelete.js";

const HOUR = 3600000;
const DAY = 86400000;
const PER_DAY = 5; // removed accounts deleted in one go (the rest the next day)
let looked = 0;

// Is it this call's turn? One row in D1 says when the work was last done; changing it is what claims the day.
async function claim(db, now) {
  await db.prepare("CREATE TABLE IF NOT EXISTS upkeep (name TEXT PRIMARY KEY, at INTEGER NOT NULL)").run();
  const r = await db
    .prepare("INSERT INTO upkeep (name, at) VALUES ('daily', ?1) ON CONFLICT (name) DO UPDATE SET at = excluded.at WHERE upkeep.at <= ?2")
    .bind(now, now - DAY)
    .run();
  return !!(r && r.meta && r.meta.changes > 0);
}

// Removed accounts whose 12 months are over.
export async function expireRemoved(env, now = Date.now()) {
  const kv = env.PUBLISHED_HTML;
  const list = (await kv.get("removed-users", "json").catch(() => null)) || [];
  const over = list.filter((r) => now - Date.parse(r.at) >= REMOVED_DAYS * DAY).slice(0, PER_DAY);
  for (const r of over) {
    const user = await getRow(env.DB, "User", r.userId);
    const grant = await kv.get(`grant:${r.userId}`, "json").catch(() => null);
    // Only an account that is still removed: one that was let back in keeps everything.
    if (user && user.role !== "admin" && grant && grant.removed === true) await deleteAccountData(env, user);
    await forgetRemoved(kv, { userId: r.userId, email: r.email });
  }
  return over.length;
}

// -> true when this call did the day's work.
export async function dailyCleanup(env, now = Date.now()) {
  if (!env || !env.DB || !env.PUBLISHED_HTML || now - looked < HOUR) return false;
  looked = now;
  if (!(await claim(env.DB, now))) return false;
  const step = (p) => p.catch((e) => console.error("cleanup:", String((e && e.message) || e)));
  await step(expireRemoved(env, now));
  await step(expireTrials(env.DB, now));
  await step(expireChildBlocks(env.DB, now));
  await step(expireBans(env.DB, now));
  await step(env.DB.prepare("DELETE FROM sessions WHERE expires < ?").bind(now).run());
  await step(env.DB.prepare("DELETE FROM codes WHERE expires < ?").bind(now).run());
  return true;
}
