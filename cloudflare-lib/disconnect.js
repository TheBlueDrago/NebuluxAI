// Disconnecting an app someone connected (Settings, Connectors in Nebulux AI and in Nebulux Orbit, which share one list:
// the orbit_connections table). What the Privacy Policy says: the permission we kept for the app is deleted, and when
// someone's last Google app goes, the permission is withdrawn with Google too.
// Not before the last one: Google keeps one permission for all of a person's Google apps here (connectAddress asks with
// include_granted_scopes), so withdrawing it for Gmail would also stop their Calendar, Drive and the others.
// Nebulux Orbit's own server does the same for the disconnects it handles (nebulux-orbit, backend/orbit.js).
import { unseal } from "./seal.js";
import { GOOGLE_APPS } from "./apps.js";

const googleRows = async (db, uid) =>
  ((await db.prepare("SELECT provider, refresh FROM orbit_connections WHERE user_id = ?").bind(uid).all().catch(() => null))?.results || []).filter((r) => GOOGLE_APPS[r.provider]);

async function withdrawAtGoogle(env, uid, row) {
  const token = await unseal(env, row.refresh, uid + "|" + row.provider).catch(() => null);
  if (!token) return false;
  // Google being unreachable doesn't stop the disconnect: our copy is deleted either way.
  await fetch("https://oauth2.googleapis.com/revoke", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ token }) }).catch(() => null);
  return true;
}

// One app. -> { ok, withdrawn }
export async function disconnectApp(env, db, uid, provider) {
  const rows = GOOGLE_APPS[provider] ? await googleRows(db, uid) : [];
  const row = rows.find((r) => r.provider === provider);
  await db.prepare("DELETE FROM orbit_connections WHERE user_id = ? AND provider = ?").bind(uid, provider).run();
  return { ok: true, withdrawn: !!row && rows.length === 1 && (await withdrawAtGoogle(env, uid, row)) };
}

// Every Google app of an account that's being deleted (accountdelete.js deletes the rows).
export async function withdrawAllGoogle(env, db, uid) {
  let n = 0;
  for (const row of await googleRows(db, uid)) if (await withdrawAtGoogle(env, uid, row)) n++;
  return n;
}
