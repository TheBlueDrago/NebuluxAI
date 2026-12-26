// A person's usage limits, for the Monitor page (admins only; see cloudflare-lib/creditSession.js).
// Body: { userId, action }
//   "get"   -> { credits: { plan, planSource, planEndsAt, limits } }
//   "reset" -> the same, after both their limits start over
// (It used to add credits for one AI. Since 2026-11-03 every AI shares one pool of tokens, so those
// credits no longer did anything for the person.)
import { json, base44 } from "../../../../../cloudflare-lib/published.js";
import { currentUser, entitlement, creditStatus } from "../../../../../cloudflare-lib/credits.js";
import { resetPool } from "../../../../../cloudflare-lib/creditSession.js";
import { logAdmin } from "../../../../../cloudflare-lib/audit.js";

export async function onRequestPost(context) {
  const { request, env } = context;
  const kv = env.PUBLISHED_HTML;
  try {
    const admin = await currentUser(request);
    if (!admin) return json({ error: "Please sign in." }, 401);
    if (admin.role !== "admin") return json({ error: "Admins only." }, 403);

    const body = await request.json().catch(() => ({}));
    const userId = String(body.userId || "");
    if (!userId) return json({ error: "userId required" }, 400);
    const target = await base44(request, "GET", `entities/User/${encodeURIComponent(userId)}`).catch(() => null);
    if (!target || !target.id) return json({ error: "User not found." }, 404);
    if (!env.DB) return json({ error: "The limits can't be read right now. Try again later." }, 503);

    if (body.action === "reset") {
      await resetPool(env.DB, target.id);
      await logAdmin(kv, admin, "limits-reset", { userId: target.id, email: target.email || "" }, request);
    } else if (body.action !== "get") return json({ error: "Unknown action." }, 400);

    const { plan, planSource, planEndsAt, limits } = await creditStatus(kv, await entitlement(kv, request, target, { other: true }), env.DB);
    return json({ credits: { plan, planSource, planEndsAt, limits } });
  } catch (err) {
    return json({ error: (err && err.message) || "Could not load the limits." }, 400);
  }
}
