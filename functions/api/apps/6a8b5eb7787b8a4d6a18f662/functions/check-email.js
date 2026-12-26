// Replaces Base44's check-email, which sign-up calls first. When the Base44 allowance ran
// out it failed with 402 and sign-up broke with it. { email } -> { status }
//   "removed"   — an admin removed an account with this address, so it can't sign up again
//   "available" — otherwise; the register step itself still refuses an existing account, and an address
//                 blocked after an under-13 birthday (cloudflare-lib/childblock.js) or a ban (banblock.js)
//                 without saying why.
// (Deleted accounts aren't remembered any more, owner + Vidish 2026-12-23: the address isn't kept.)
import { json } from "../../../../../cloudflare-lib/published.js";
import { allow, TOO_MANY } from "../../../../../cloudflare-lib/ratelimit.js";
import { removedEmailKey } from "../../../../../cloudflare-lib/bans.js";
import { networkFull } from "../../../../../cloudflare-lib/networks.js";

export async function onRequestPost(context) {
  const { request, env } = context;
  try {
    // Anyone can ask (it runs before sign-up), so it's limited per network instead of per account.
    const ip = request.headers.get("cf-connecting-ip") || "unknown";
    if (!(await allow(`check-email:${ip}`, 60, 3600))) return json({ status: "invalid", error: TOO_MANY }, 429);
    const body = await request.json().catch(() => ({}));
    const email = String(body.email || "").trim().toLowerCase();
    if (!email) return json({ status: "invalid" }, 400);
    // An admin removed an account with this email: it can't sign up again.
    const removed = await env.PUBLISHED_HTML.get(removedEmailKey(email));
    if (removed) return json({ status: "removed" });
    // Too many accounts made on this network lately (cloudflare-lib/networks.js).
    if (await networkFull(env.PUBLISHED_HTML, request)) return json({ status: "network-limit" });
    return json({ status: "available" });
  } catch {
    return json({ status: "available" });
  }
}
