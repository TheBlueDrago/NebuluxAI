// Admin-only: records plan grants and bans/blocks where users can't edit them
// (User.plan/banned are self-editable via updateMe, so the credit system ignores
// them). The Monitor page calls this alongside its User update. Also used once to
// snapshot every existing user's plan and bonus balance when server-side credits
// went live. Body: { grants: [{ userId, plan?, planExpiresAt?, seats?, banned?, blockedUntil?, bonus? }] }
// (Secret can't be granted any more; Enterprise takes the number of seats.)
// Plans (owner 2026-12-21): Monitor can always change a free, trial or granted plan, but never a plan
// someone bought: those grants are refused (and so are they while purchases can't be checked).
import { json } from "../../../../../cloudflare-lib/published.js";
import { currentUser, applyGrant, boughtPlanOf } from "../../../../../cloudflare-lib/credits.js";
import { logAdmin } from "../../../../../cloudflare-lib/audit.js";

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
    const grants = Array.isArray(body.grants) ? body.grants : [];
    const saved = [];
    const refused = [];
    for (const g of grants) {
      if (!g || typeof g.userId !== "string" || !g.userId) continue;
      if ("plan" in g && !PLANS.includes(g.plan)) continue;
      if ("plan" in g || "planExpiresAt" in g || "seats" in g) {
        const bought = await boughtPlanOf(request, g.userId);
        if (bought !== "free") {
          refused.push({ userId: g.userId, reason: bought ? `They bought ${bought[0].toUpperCase() + bought.slice(1)}, so their plan can't be changed from Monitor.` : "Their purchases couldn't be checked right now, so their plan wasn't changed. Try again in a minute." });
          continue;
        }
      }
      await applyGrant(env.PUBLISHED_HTML, g.userId, g);
      saved.push(g.userId);
      const changed = {};
      for (const f of ["plan", "planExpiresAt", "banned", "blockedUntil", "seats", "bonus", "removed", "email"]) if (f in g) changed[f] = g[f];
      const action = "removed" in g ? (g.removed ? "remove-account" : "restore-account") : "grant";
      await logAdmin(env.PUBLISHED_HTML, user, action,{ userId: g.userId, ...changed }, request);
    }
    if (refused.length && !saved.length) return json({ error: refused[0].reason, refused }, 409);
    return json({ ok: true, saved: saved.length, refused });
  } catch (err) {
    return json({ error: "Could not save grants.", detail: String((err && err.message) || err) }, 500);
  }
}
