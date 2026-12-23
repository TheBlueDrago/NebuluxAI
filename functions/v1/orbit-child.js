// Under-13 accounts found by Nebulux Orbit (owner + Vidish 2026-12-23). Orbit and Nebulux AI share accounts, so when
// someone enters an under-13 birthday in Orbit, Orbit's server asks here and the whole account is deleted with
// everything that belongs to it (cloudflare-lib/accountdelete.js), and the email address is kept only as a
// scrambled code for 12 months so it can't sign up again with a different birthday (cloudflare-lib/childblock.js).
// Only Orbit's server can call this (the private link code, cloudflare-lib/servicelink.js), and it only deletes an
// account whose birthday on record really is under 13.
//   POST { user_id }   with the header  x-orbit-link: <code>   -> { ok: true, removed: true | false }
import { linkSecret, sameSecret, LINK_HEADER } from "../../cloudflare-lib/servicelink.js";
import { getRow } from "../../cloudflare-lib/db.js";
import { ageOf, MIN_AGE } from "../../cloudflare-lib/agegate.js";
import { deleteAccountData } from "../../cloudflare-lib/accountdelete.js";
import { blockChild } from "../../cloudflare-lib/childblock.js";

const reply = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

// The birthday on record for this account, in either app's table (they're set together).
export async function recordedBirth(db, uid) {
  for (const table of ["user_ages", "orbit_ages"]) {
    const row = await db.prepare(`SELECT birth FROM ${table} WHERE user_id = ?`).bind(uid).first().catch(() => null);
    if (row && row.birth) return row.birth;
  }
  return null;
}

export async function onRequestPost({ request, env }) {
  const sent = request.headers.get(LINK_HEADER) || "";
  const secret = sent && env.DB ? await linkSecret(env.DB).catch(() => null) : null;
  if (!secret || !sameSecret(sent, secret)) return reply({ error: "Not allowed." }, 401);
  const body = await request.json().catch(() => ({}));
  const uid = String((body && body.user_id) || "");
  if (!/^[A-Za-z0-9_-]{6,64}$/.test(uid)) return reply({ error: "Send the account." }, 400);
  const birth = await recordedBirth(env.DB, uid);
  if (!birth || ageOf(birth) >= MIN_AGE) return reply({ ok: true, removed: false });
  const user = (await getRow(env.DB, "User", uid)) || { id: uid };
  if (user.email) await blockChild(env.DB, user.email);
  await deleteAccountData(env, user);
  return reply({ ok: true, removed: true });
}
