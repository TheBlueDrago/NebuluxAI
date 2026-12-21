// One free Pro week per person (owner 2026-12-21). When a new account is made, its email address is
// written here in a scrambled form (a SHA-256 fingerprint, never the address itself). If that address
// already had a trial (for example an account that was deleted and made again), the new account gets
// noTrial and starts on Free. Gmail ignores dots and anything after "+", so those count as one address.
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

let ready = false;
async function ensure(db) {
  if (ready) return;
  await db.prepare("CREATE TABLE IF NOT EXISTS trial_used (email_key TEXT PRIMARY KEY, user_id TEXT NOT NULL, at TEXT NOT NULL)").run();
  ready = true;
}

// -> true when this account gets the free week, false when the address already had one.
export async function claimTrial(db, email, userId) {
  if (!db || !trialEmail(email) || !userId) return false;
  await ensure(db);
  const key = await fingerprint(email);
  await db.prepare("INSERT OR IGNORE INTO trial_used (email_key, user_id, at) VALUES (?, ?, ?)").bind(key, userId, new Date().toISOString()).run();
  const row = await db.prepare("SELECT user_id FROM trial_used WHERE email_key = ?").bind(key).first();
  if (row && row.user_id === userId) return true;
  await update(db, "User", { system: true }, userId, { noTrial: true });
  return false;
}
