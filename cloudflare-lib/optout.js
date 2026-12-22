// Stopping announcement emails with one click (functions/unsubscribe.js). The US CAN-SPAM law says every
// commercial email needs a working way to opt out that doesn't need a sign-in, honored within 10 business
// days (we honor it at once), plus the sender's postal address (functions/.../announce.js adds both).
// The link carries the account id and an HMAC of it, signed with a random key that's made on first use and
// kept in D1, so nobody can stop someone else's emails and no email address goes in the link.
// Opt-outs are kept by email address (table email_optout), so they still hold if that person deletes their
// account and makes a new one.
const enc = new TextEncoder();
const b64u = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export const normEmail = (e) => String(e || "").trim().toLowerCase();

async function ensure(db) {
  await db.prepare("CREATE TABLE IF NOT EXISTS email_optout (email TEXT PRIMARY KEY, at INTEGER NOT NULL)").run();
  await db.prepare("CREATE TABLE IF NOT EXISTS app_secrets (name TEXT PRIMARY KEY, value TEXT NOT NULL)").run();
}

async function signingKey(db) {
  await ensure(db);
  const read = () => db.prepare("SELECT value FROM app_secrets WHERE name = 'unsubscribe'").first();
  let row = await read();
  if (!row) {
    const value = [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, "0")).join("");
    // INSERT OR IGNORE: if two requests make one at once, both use whichever was saved first.
    await db.prepare("INSERT OR IGNORE INTO app_secrets (name, value) VALUES ('unsubscribe', ?)").bind(value).run();
    row = await read();
  }
  return crypto.subtle.importKey("raw", enc.encode(row.value), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
}

async function tokenFor(db, userId) {
  return b64u(await crypto.subtle.sign("HMAC", await signingKey(db), enc.encode(`unsubscribe:${userId}`)));
}

// The link put in an announcement.
export async function optoutUrl(db, origin, userId) {
  return `${origin}/unsubscribe?u=${encodeURIComponent(userId)}&t=${await tokenFor(db, userId)}`;
}

// Whether t is the right token for that account (compared in constant time).
export async function tokenOk(db, userId, t) {
  if (!userId || !t || String(userId).length > 100) return false;
  const want = await tokenFor(db, String(userId));
  const got = String(t);
  if (got.length !== want.length) return false;
  let diff = 0;
  for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ got.charCodeAt(i);
  return diff === 0;
}

export async function optOut(db, email) {
  const e = normEmail(email);
  if (!e) return;
  await ensure(db);
  await db.prepare("INSERT OR REPLACE INTO email_optout (email, at) VALUES (?, ?)").bind(e, Date.now()).run();
}

// Every email address that asked for no announcements.
export async function optedOut(db) {
  await ensure(db);
  const r = await db.prepare("SELECT email FROM email_optout").all();
  return new Set(((r && r.results) || []).map((x) => normEmail(x.email)));
}

// The account's email, for an unsubscribe link (the link carries only the account id).
export async function emailOfUser(db, userId) {
  const row = await db
    .prepare("SELECT json_extract(data, '$.email') AS email FROM rows WHERE entity = 'User' AND id = ?")
    .bind(String(userId))
    .first()
    .catch(() => null);
  return row ? normEmail(row.email) : "";
}
