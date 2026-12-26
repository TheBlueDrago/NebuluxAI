// The user agreement (components/TermsGate.jsx). Everyone accepts it once before using the app;
// after that they are not asked again until the Terms or Privacy Policy change (TERMS_VERSION is their
// "Last updated" date, and a number when they changed twice that day: cloudflare-lib/legalDate.js), then everyone
// is asked again. An account that never accepted within 30 days counts as inactive: it's listed for
// admins in Monitor (action "overdue") to delete. Nothing is deleted automatically.
//
// { action: "get" }               -> { accepted, version, returning, deadline }
// { action: "accept", version }   -> { accepted: true }
// { action: "decline", confirmed } -> { removed: true } (only the owner can restore it, in Monitor, for 12 months;
//                                     then the account is deleted, cloudflare-lib/cleanup.js)
// { action: "overdue" } (admins)  -> { users: [{ id, email, name, lastAccepted, created }], checked, accepted }
//
// KV (PUBLISHED_HTML): terms:<userId> = { version, at } (the latest acceptance).
import { json, base44 } from "../../../../../cloudflare-lib/published.js";
import { currentUser, applyGrant } from "../../../../../cloudflare-lib/credits.js";
import { logAdmin } from "../../../../../cloudflare-lib/audit.js";
import { mirrorGrant } from "../../../../../cloudflare-lib/db.js";
import { TERMS_VERSION, EXEMPT, exempt } from "../../../../../cloudflare-lib/terms.js";
import { LEGAL_UPDATED } from "../../../../../cloudflare-lib/legalDate.js";

export { TERMS_VERSION, EXEMPT };

export const termsVersion = () => TERMS_VERSION;
export const GRACE_DAYS = 30;
// Nobody is counted overdue before 30 days after this version went out (the Terms' "Last updated" date).
export const STARTED = Date.parse(LEGAL_UPDATED + "T00:00:00Z");
const DAY = 86400000;
const parse = (s) => {
  const t = Date.parse(/Z|[+-]\d\d:?\d\d$/.test(String(s || "")) ? s : `${s}Z`);
  return Number.isNaN(t) ? 0 : t;
};

// Overdue: never accepted, the account is over 30 days old, and the
// agreement has existed for 30 days.
export function isOverdue(rec, createdAt, now = Date.now()) {
  if (now - STARTED < GRACE_DAYS * DAY) return false;
  if (createdAt && now - createdAt < GRACE_DAYS * DAY) return false;
  return !rec || rec.version !== TERMS_VERSION; // never accepted this version
}

export async function onRequestPost(context) {
  const { request, env } = context;
  const kv = env.PUBLISHED_HTML;
  const version = termsVersion();
  try {
    const user = await currentUser(request);
    if (!user) return json({ error: "Please sign in." }, 401);
    const body = await request.json().catch(() => ({}));
    const key = `terms:${user.id}`;

    if (body.action === "overdue") {
      if (user.role !== "admin") return json({ error: "Admins only." }, 403);
      const users = (await base44(request, "GET", "entities/User?limit=5000").catch(() => [])) || [];
      // Accounts already removed in Monitor don't count (they're gone), nor admins or the owner's own.
      const removed = new Set(((await kv.get("removed-users", "json")) || []).map((r) => r.userId));
      const out = [];
      let checked = 0, accepted = 0;
      for (const u of users) {
        if (!u || !u.id || u.role === "admin" || exempt(u) || u.removed === true || removed.has(u.id)) continue;
        checked++;
        const rec = await kv.get(`terms:${u.id}`, "json");
        if (rec && rec.version === TERMS_VERSION) accepted++;
        if (isOverdue(rec, parse(u.created_date))) out.push({ id: u.id, email: u.email || "", name: u.full_name || "", lastAccepted: (rec && rec.at) || null, created: u.created_date || null });
      }
      return json({ users: out, checked, accepted });
    }

    if (body.action === "accept") {
      if (body.version !== version) return json({ error: "The terms were just updated. Reload the page and read them again.", version }, 409);
      const prev = await kv.get(key, "json");
      if (!prev || prev.version !== version) await kv.put(key, JSON.stringify({ version, at: new Date().toISOString() }));
      return json({ accepted: true, version });
    }

    // "I don't agree": the account is removed the same way an admin removes one in Monitor (blocked,
    // its email blocked too, listed under "Removed accounts"). Nothing is deleted for 12 months, so only the
    // owner can bring it back there (Restore); then cleanup.js deletes the account. The owner's and admins' accounts can't be removed this way.
    if (body.action === "decline") {
      if (body.confirmed !== true) return json({ error: "Confirm first." }, 400);
      if (user.role === "admin" || exempt(user)) return json({ error: "This account can't be removed." }, 400);
      await applyGrant(kv, user.id, { removed: true, email: user.email || "" });
      await mirrorGrant(env.DB, user.id, { removed: true }).catch(() => {}); // Nebulux Orbit reads it on the row
      await logAdmin(kv, user, "decline-terms", { userId: user.id, email: user.email || "" }, request).catch(() => {});
      // Signed out everywhere: every sign-in of this account ends now (owner 2026-12-22).
      if (env.DB) await env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(user.id).run().catch(() => {});
      return json({ removed: true });
    }

    const rec = await kv.get(key, "json");
    // 30 days from when this version went out (or from signing up, for newer accounts).
    const since = Math.max(parse(user.created_date), STARTED);
    return json({
      accepted: !!rec && rec.version === version,
      version,
      returning: !!rec,
      deadline: new Date(since + GRACE_DAYS * DAY).toISOString(),
    });
  } catch {
    // The check failed: ask them to accept (the app remembers an earlier yes on the device).
    return json({ accepted: false, version, unknown: true });
  }
}
