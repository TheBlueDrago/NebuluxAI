// Admin-only: records plan grants and bans/blocks where users can't edit them
// (User.plan/banned are self-editable via updateMe, so the credit system ignores
// them), and puts the same change on the account's own row (db.js mirrorGrant), which signing in, Nebulux Orbit
// and Monitor's list read. Also used once to
// snapshot every existing user's plan and bonus balance when server-side credits
// went live. Body: { grants: [{ userId, plan?, planExpiresAt?, seats?, banned?, blockedUntil?, bonus? }] }
// (Secret can't be granted any more; Enterprise takes the number of seats.)
// Plans (owner 2026-12-21): Monitor can always change a free or granted plan, but never a plan someone
// bought: those grants are refused (and so are they while purchases can't be checked). A plan change
// doesn't end the free week of Pro; { endTrial: "terms" | "abuse" } does, and only for breaking the Terms
// or abusing the offer (owner + Vidish 2026-12-23).
// { action: "delete-child", userId }: a parent or guardian asked, or the account is known to be under 13.
// The account and its information are deleted (cloudflare-lib/accountdelete.js) and the email is kept
// only as a scrambled code for 12 months (cloudflare-lib/childblock.js). Can't be used on an admin.
// { action: "unblock-email", email } -> { ok, was }: lets the address of someone who deleted their account while
// it was suspended or banned sign up again (cloudflare-lib/banblock.js). The address isn't kept or logged.
import { json } from "../../../../../cloudflare-lib/published.js";
import { currentUser, applyGrant, boughtPlanOf } from "../../../../../cloudflare-lib/credits.js";
import { ENTERPRISE_ON } from "../../../../../cloudflare-lib/payments.js";
import { logAdmin } from "../../../../../cloudflare-lib/audit.js";
import { getRow, mirrorGrant } from "../../../../../cloudflare-lib/db.js";
import { deleteAccountData } from "../../../../../cloudflare-lib/accountdelete.js";
import { blockChild } from "../../../../../cloudflare-lib/childblock.js";
import { liftBan } from "../../../../../cloudflare-lib/banblock.js";

const PLANS = ["free", "pro", "team", "enterprise"];

export async function onRequestPost(context) {
  const { request, env } = context;
  try {
    const user = await currentUser(request);
    if (!user) return json({ error: "Please sign in." }, 401);
    if (user.role !== "admin") return json({ error: "Admins only." }, 403);

    let body;
    try {
      body = await request.json();
    } catch {
      return json({ error: "Invalid request body" }, 400);
    }
    // Monitor asks which accounts were removed, to hide them.
    if (body.action === "removed")
      return json({
        removed: (await env.PUBLISHED_HTML.get("removed-users", "json")) || [],
        held: (await env.PUBLISHED_HTML.get("net-held", "json")) || [],
      });
    if (body.action === "delete-child") {
      const uid = typeof body.userId === "string" ? body.userId : "";
      const target = uid && env.DB ? await getRow(env.DB, "User", uid) : null;
      if (!target) return json({ error: "That account doesn't exist any more." }, 404);
      if (target.role === "admin") return json({ error: "An admin account can't be deleted this way." }, 400);
      if (target.email) await blockChild(env.DB, target.email);
      const r = await deleteAccountData(env, target);
      await logAdmin(env.PUBLISHED_HTML, user, "delete-child", { userId: uid }, request);
      return json({ ok: true, ...r });
    }
    if (body.action === "unblock-email") {
      const was = await liftBan(env.DB, String(body.email || "").slice(0, 200));
      if (was) await logAdmin(env.PUBLISHED_HTML, user, "unblock-email", {}, request);
      return json({ ok: true, was });
    }
    const grants = Array.isArray(body.grants) ? body.grants : [];
    const saved = [];
    const refused = [];
    for (const g of grants) {
      if (!g || typeof g.userId !== "string" || !g.userId) continue;
      if ("plan" in g && !PLANS.includes(g.plan)) continue;
      // Enterprise is paused (Vidish 2026-12-23): Monitor can't give it to anyone until it's back on.
      if (g.plan === "enterprise" && !ENTERPRISE_ON) {
        refused.push({ userId: g.userId, reason: "Enterprise is paused, so it can't be given from Monitor." });
        continue;
      }
      if ("plan" in g || "planExpiresAt" in g || "seats" in g) {
        const bought = await boughtPlanOf(request, g.userId);
        if (bought !== "free") {
          refused.push({ userId: g.userId, reason: bought ? `They bought ${bought[0].toUpperCase() + bought.slice(1)}, so their plan can't be changed from Monitor.` : "Their purchases couldn't be checked right now, so their plan wasn't changed. Try again in a minute." });
          continue;
        }
      }
      await applyGrant(env.PUBLISHED_HTML, g.userId, g);
      await mirrorGrant(env.DB, g.userId, g);
      saved.push(g.userId);
      const changed = {};
      for (const f of ["plan", "planExpiresAt", "banned", "blockedUntil", "seats", "bonus", "removed", "email", "endTrial"]) if (f in g) changed[f] = g[f];
      const action = "removed" in g ? (g.removed ? "remove-account" : "restore-account") : "endTrial" in g ? "end-free-week" : "grant";
      await logAdmin(env.PUBLISHED_HTML, user, action, { userId: g.userId, ...changed }, request);
    }
    if (refused.length && !saved.length) return json({ error: refused[0].reason, refused }, 409);
    return json({ ok: true, saved: saved.length, refused });
  } catch (err) {
    return json({ error: "Could not save grants.", detail: String((err && err.message) || err) }, 500);
  }
}
