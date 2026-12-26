// Nebulux Orbit (https://github.com/TheBlueDrago/nebulux-orbit) is its own website with its own backend. This is the
// part of it that has to be on nebuluxai.com:
//   { action: "link" }                     (from ConnectOrbit.jsx, with the person's Nebulux sign-in)
//                                          -> { code }   a one-time code, good for 5 minutes, that Orbit trades for its sign-in
//   { action: "signup_settings" }          -> { turnstile_site_key }
//   { action: "signup" | "signup_verify" | "signup_resend" }   Orbit's sign-up page: Orbit can't send email itself
// and what the connected apps share (functions/v1/connect, orbit-google, orbit-github, github/callback/orbit.js).
// The chat, plans, usage and saved data that used to answer here too (with a weekly allowance and older Terms) are
// closed: Orbit's own server does all of that, with one limit, 50 credits every 5 hours (Vidish 2026-12-23: the Terms
// and the code must agree). Every other action gets 410.
import { currentUser } from "../../cloudflare-lib/credits.js";
import { accountBlocked, BLOCKED_MESSAGE } from "../../cloudflare-lib/bans.js";
import { allow } from "../../cloudflare-lib/ratelimit.js";
import { seal, unseal, isSealed } from "../../cloudflare-lib/seal.js";
import { handleAuth, sha } from "../../cloudflare-lib/auth.js";
import { update } from "../../cloudflare-lib/db.js";
import { turnstileOn } from "../../cloudflare-lib/turnstile.js";

const ORIGINS = [/^https:\/\/nebuluxorbit\.thebluedragonstriker\.workers\.dev$/, /^https:\/\/([a-z0-9-]+\.)?nebulux-orbit\.pages\.dev$/, /^https:\/\/orbit\.nebuluxai\.com$/, /^https:\/\/nebuluxai\.com$/, /^http:\/\/localhost(:\d+)?$/];
const ORBIT_HOME = "https://nebuluxorbit.thebluedragonstriker.workers.dev";
const corsFor = (request) => {
  const o = request.headers.get("Origin") || "";
  return { "Access-Control-Allow-Origin": ORIGINS.some((r) => r.test(o)) ? o : "https://nebuluxorbit.thebluedragonstriker.workers.dev", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type, Authorization", Vary: "Origin" };
};
const out = (request, obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json", ...corsFor(request) } });
export const randHex = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, "0")).join("");
const rand = randHex;
// Addresses the Orbit site can come back to after connecting something (orbit-google/start.js).
export const ORBIT_RETURN = [/^https:\/\/nebuluxorbit\.thebluedragonstriker\.workers\.dev(\/|$)/, /^https:\/\/orbit\.nebuluxai\.com(\/|$)/, /^http:\/\/localhost(:\d+)?(\/|$)/];

let ready = null;
const ensure = (db) =>
  (ready ||= db.batch([
    db.prepare("CREATE TABLE IF NOT EXISTS orbit_codes (code TEXT PRIMARY KEY, user_id TEXT NOT NULL, name TEXT, exp INTEGER NOT NULL)"),
    db.prepare("CREATE TABLE IF NOT EXISTS orbit_tokens (token TEXT PRIMARY KEY, user_id TEXT NOT NULL, name TEXT, at INTEGER NOT NULL)"),
    db.prepare("CREATE TABLE IF NOT EXISTS orbit_data (user_id TEXT PRIMARY KEY, data TEXT NOT NULL, at INTEGER NOT NULL)"),
    // Connections (Gmail for now): the permission Google gave, kept until they disconnect.
    // Orbit is for ages 13 and up: the birthday is asked once and can't be changed afterwards.
    db.prepare("CREATE TABLE IF NOT EXISTS orbit_ages (user_id TEXT PRIMARY KEY, birth TEXT NOT NULL, at INTEGER NOT NULL)"),
    // Which version of Orbit's Terms and Privacy Policy each person accepted, and when.
    db.prepare("CREATE TABLE IF NOT EXISTS orbit_terms (user_id TEXT PRIMARY KEY, version TEXT NOT NULL, at INTEGER NOT NULL)"),
    db.prepare("CREATE TABLE IF NOT EXISTS orbit_states (state TEXT PRIMARY KEY, user_id TEXT NOT NULL, back TEXT NOT NULL, exp INTEGER NOT NULL)"),
    db.prepare("CREATE TABLE IF NOT EXISTS orbit_connections (user_id TEXT NOT NULL, provider TEXT NOT NULL, refresh TEXT NOT NULL, email TEXT, at INTEGER NOT NULL, PRIMARY KEY (user_id, provider))"),
  ])
    // scopes: what the person actually granted (Google's own list). status: "reconnect" once the permission stops working.
    .then(async () => {
      const cols = ((await db.prepare("PRAGMA table_info(orbit_connections)").all()).results || []).map((c) => c.name);
      for (const c of ["scopes", "status"]) if (!cols.includes(c)) await db.prepare(`ALTER TABLE orbit_connections ADD COLUMN ${c} TEXT`).run();
    })
    .catch((e) => { ready = null; throw e; }));
export const orbitEnsure = ensure;

export async function orbitUserByToken(db, token) {
  if (!/^[a-f0-9]{48}$/i.test(String(token || ""))) return null;
  return await db.prepare("SELECT user_id, name FROM orbit_tokens WHERE token = ?").bind(String(token)).first();
}
// ---- Connected apps (only after the person connects them; sending and adding only when they confirm) ----
// What each permission covers, by the names Orbit's Settings → Connectors uses. A connection asks only
// for "read" at first; Gmail's "send" is asked for separately, the first time they turn sending on.
// Gmail reads with gmail.readonly because the inbox list shows each email's short preview.
const G = "https://www.googleapis.com/auth/";
export const SCOPE_NEEDS = {
  gmail: { read: G + "gmail.readonly", send: G + "gmail.send" },
  calendar: { read: G + "calendar.events", add: G + "calendar.events" },
  drive: { read: G + "drive.readonly" },
  youtube: { read: G + "youtube.readonly" },
  tasks: { read: G + "tasks.readonly" },
  // Google Contacts, connected from Connectors (functions/v1/connect)
  contacts: { read: G + "contacts.readonly" },
};
// The permissions a connection is missing ("Needs additional access"). Connections made before Orbit
// kept the granted list (scopes null) count as having what was asked for then.
export const needsOf = (provider, scopes) => (scopes == null ? [] : Object.entries(SCOPE_NEEDS[provider] || {}).filter(([, sc]) => !String(scopes).split(/\s+/).includes(sc)).map(([k]) => k));
// What Connect asks Google for: reading, plus one extra permission when the person asked for it.
export const GOOGLE_SCOPES = Object.fromEntries(Object.entries(SCOPE_NEEDS).map(([p, n]) => [p, "openid email " + n.read]));
export const scopesFor = (provider, add) => [...new Set((GOOGLE_SCOPES[provider] + " " + ((add && add !== "read" && SCOPE_NEEDS[provider][add]) || "")).trim().split(" "))].join(" ");
// The address of Google's (or GitHub's) own permission screen for one connection. A one-time state
// (10 minutes) remembers who is connecting and where to go back to (orbit-google/callback.js,
// github/callback/orbit.js). GitHub uses Nebulux Code's app, under its registered return address.
export async function connectAddress(env, db, origin, uid, provider, add, back) {
  const state = randHex(16);
  await db.prepare("INSERT INTO orbit_states (state, user_id, back, exp) VALUES (?, ?, ?, ?)").bind(state, uid, provider + " " + back, Date.now() + 600000).run();
  const github = provider === "github", g = new URL(github ? "https://github.com/login/oauth/authorize" : "https://accounts.google.com/o/oauth2/v2/auth");
  const set = (k, v) => g.searchParams.set(k, v);
  set("client_id", String(github ? env.GITHUB_CLIENT_ID : env.GOOGLE_CLIENT_ID).trim());
  set("redirect_uri", origin + (github ? "/github/callback/orbit" : "/v1/orbit-google/callback"));
  if (github) set("scope", "read:user repo");
  else { set("response_type", "code"); set("scope", scopesFor(provider, add)); set("access_type", "offline"); set("prompt", "consent"); set("include_granted_scopes", "true"); }
  set("state", state);
  return g.toString();
}
const connBind = (uid, provider) => uid + "|" + provider;
const markReconnect = (db, uid, provider) => db.prepare("UPDATE orbit_connections SET status = 'reconnect' WHERE user_id = ? AND provider = ?").bind(uid, provider).run().catch(() => {});
// { token, email, scopes } when it works; otherwise { status: "none" | "reconnect" | "down" }.
export async function googleAccess(env, db, uid, provider) {
  const c = await db.prepare("SELECT refresh, email, scopes, status FROM orbit_connections WHERE user_id = ? AND provider = ?").bind(uid, provider).first();
  if (!c) return { status: "none" };
  const refresh = await unseal(env, c.refresh, connBind(uid, provider));
  if (!refresh) { await markReconnect(db, uid, provider); return { status: "reconnect" }; }
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, refresh_token: refresh, grant_type: "refresh_token" }),
  }).catch(() => null);
  const t = r && r.ok ? await r.json().catch(() => null) : null;
  if (!t || !t.access_token) {
    // Google says the permission is gone (taken back, expired, or the password changed).
    const e = r && !r.ok ? await r.json().catch(() => ({})) : {};
    if (e.error === "invalid_grant" || (r && r.status === 401)) { await markReconnect(db, uid, provider); return { status: "reconnect" }; }
    return { status: "down" };
  }
  // Keep the granted list current (a permission can be taken back at Google) and seal an older plain token.
  const scopes = t.scope ? String(t.scope) : c.scopes;
  if (!isSealed(c.refresh) || scopes !== c.scopes || c.status) {
    try {
      await db.prepare("UPDATE orbit_connections SET refresh = ?, scopes = ?, status = NULL WHERE user_id = ? AND provider = ?").bind(isSealed(c.refresh) ? c.refresh : await seal(env, refresh, connBind(uid, provider)), scopes, uid, provider).run();
    } catch {}
  }
  return { token: t.access_token, email: c.email, scopes };
}
// GitHub's permission doesn't expire; a 401 from GitHub means it was taken back.
export async function githubAccess(env, db, uid) {
  const c = await db.prepare("SELECT refresh, email, status FROM orbit_connections WHERE user_id = ? AND provider = 'github'").bind(uid).first();
  if (!c) return { status: "none" };
  const tok = await unseal(env, c.refresh, connBind(uid, "github"));
  if (!tok) { await markReconnect(db, uid, "github"); return { status: "reconnect" }; }
  if (!isSealed(c.refresh)) await seal(env, tok, connBind(uid, "github")).then((v) => db.prepare("UPDATE orbit_connections SET refresh = ? WHERE user_id = ? AND provider = 'github'").bind(v, uid).run()).catch(() => {});
  return { token: tok, email: c.email };
}

export const onRequestOptions = ({ request }) => new Response(null, { status: 204, headers: corsFor(request) });

export async function onRequestPost({ request, env }) {
  const db = env.DB;
  if (!db) return out(request, { error: "Nebulux Orbit isn't available right now." }, 503);
  try {
    await ensure(db);
    const body = await request.json().catch(() => ({}));
    const action = String(body.action || "");

    if (action === "link") {
      const user = await currentUser(request);
      if (!user) return out(request, { error: "Sign in to Nebulux AI first." }, 401);
      if (await accountBlocked(env.PUBLISHED_HTML, user)) return out(request, { error: BLOCKED_MESSAGE, blocked: true }, 403);
      if (!(await allow(`orbit-link:${user.id}`, 10, 600))) return out(request, { error: "Too many tries. Wait a few minutes." }, 429);
      const code = rand(16);
      await db.prepare("INSERT INTO orbit_codes (code, user_id, name, exp) VALUES (?, ?, ?, ?)").bind(code, user.id, String(user.full_name || "").slice(0, 60), Date.now() + 5 * 60000).run();
      return out(request, { code });
    }
    // Orbit's sign-up page (nebulux-orbit: /signup). Orbit's own backend can't send email, so the account
    // is made here, by the same code as nebuluxai.com's sign-up: the password rules, the "I'm not a robot"
    // check, a 6-digit code to confirm the email, the welcome email and the owner told about new accounts.
    // Once the code is right, Orbit gets its own sign-in (the Nebulux session that comes with it is ended).
    if (action === "signup_settings") return out(request, { turnstile_site_key: turnstileOn(env) ? env.TURNSTILE_SITE_KEY : null });
    if (action === "signup" || action === "signup_verify" || action === "signup_resend") {
      const ip = request.headers.get("cf-connecting-ip") || "x";
      if (!(await allow(`orbit-signup:${ip}`, 15, 3600))) return out(request, { error: "Too many tries. Wait a while and try again." }, 429);
      const email = String(body.email || "").trim().toLowerCase();
      if (action === "signup") {
        const r = await handleAuth(db, env, request, "auth/register", { email, password: String(body.password || ""), turnstile_token: body.turnstile_token });
        if (r.status !== 200) return out(request, { error: r.body.message, code: r.body.code }, r.status);
        // the name they chose (a new account starts with the part of the email before the @)
        const name = String(body.full_name || "").replace(/<[^>]*>/g, "").replace(/[\u0000-\u001f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 60);
        if (name) {
          const row = await db.prepare("SELECT user_id, verified FROM logins WHERE email = ?").bind(email).first();
          if (row && !row.verified) await update(db, "User", { system: true }, row.user_id, { full_name: name }).catch(() => {});
        }
        return out(request, { ok: true, email });
      }
      if (action === "signup_resend") {
        const r = await handleAuth(db, env, request, "auth/resend-otp", { email });
        return r.status === 200 ? out(request, { ok: true }) : out(request, { error: r.body.message }, r.status);
      }
      const r = await handleAuth(db, env, request, "auth/verify-otp", { email, otp_code: String(body.code || "") });
      if (r.status !== 200) return out(request, { error: r.body.message }, r.status);
      if (r.body.access_token) await db.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await sha(r.body.access_token)).run().catch(() => {});
      const u = r.body.user || {}, token = rand(24), name = String(u.full_name || "").slice(0, 60);
      await db.prepare("INSERT INTO orbit_tokens (token, user_id, name, at) VALUES (?, ?, ?, ?)").bind(token, u.id, name, Date.now()).run();
      return out(request, { token, name: name || "there" });
    }
    return out(request, { error: "Nebulux Orbit has its own address. Open " + ORBIT_HOME + " to use it.", moved: true }, 410);
  } catch (err) {
    return out(request, { error: (err && err.message) || "Something went wrong." }, 500);
  }
}
