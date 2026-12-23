// The private link between Nebulux AI and Nebulux Orbit (owner 2026-12-23: "the orbit ai ... is way dumber than
// nebulux ai"). Orbit runs on a Worker of its own, with no Gemini key, so its answers came from the weaker free backup
// model. Now Orbit's server asks Nebulux AI's server (functions/v1/orbit-ai.js) and gets the same Gemini models.
// The two servers share one database, so the link's code lives there: made at random the first time either side
// needs it, never shown, typed or sent anywhere but in the call from Orbit's server to Nebulux AI's.
// Nebulux Orbit has a copy of this file (backend/servicelink.js): keep the two the same.
// To change the code, delete the row (DELETE FROM service_links WHERE name = 'orbit'): a new one is made.
export const LINK_HEADER = "x-orbit-link";

export async function linkSecret(db, name = "orbit") {
  if (!db) return null;
  await db.prepare("CREATE TABLE IF NOT EXISTS service_links (name TEXT PRIMARY KEY, secret TEXT NOT NULL, created INTEGER NOT NULL)").run();
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const fresh = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  // Whichever side asks first makes it; both then read the same one.
  await db.prepare("INSERT OR IGNORE INTO service_links (name, secret, created) VALUES (?, ?, ?)").bind(name, fresh, Date.now()).run();
  const row = await db.prepare("SELECT secret FROM service_links WHERE name = ?").bind(name).first();
  return row && typeof row.secret === "string" && row.secret.length >= 32 ? row.secret : null;
}

// Same length and every character the same, compared without stopping early.
export function sameSecret(a, b) {
  const x = String(a || ""), y = String(b || "");
  if (!x || x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return diff === 0;
}
