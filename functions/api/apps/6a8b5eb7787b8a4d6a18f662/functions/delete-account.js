// Deletes the signed-in user's own account and what belongs to it (cloudflare-lib/accountdelete.js): the
// account, its sign-in and every signed-in device, its sites and games, chats, birthday, Orbit data,
// connected apps, game saves and the rest. The email address isn't kept, so the person can make a new
// account later (the free week stays used for 12 months: cloudflare-lib/trials.js keeps only a scrambled code).
// Deleting doesn't lift a suspension or a ban: a scrambled code of the address keeps it from signing up again until
// the suspension ends, or for 12 months after a ban (cloudflare-lib/banblock.js).
import { json } from "../../../../../cloudflare-lib/published.js";
import { currentUser } from "../../../../../cloudflare-lib/credits.js";
import { allow, TOO_MANY } from "../../../../../cloudflare-lib/ratelimit.js";
import { accountNotice } from "../../../../../cloudflare-lib/mail.js";
import { deleteAccountData } from "../../../../../cloudflare-lib/accountdelete.js";
import { banUntil, keepBan } from "../../../../../cloudflare-lib/banblock.js";

export async function onRequestPost(context) {
  const { request, env } = context;
  try {
    const user = await currentUser(request);
    if (!user) return json({ error: "Unauthorized" }, 401);
    if (!(await allow(`delete-account:${user.id}`, 5, 3600))) return json({ error: TOO_MANY }, 429);
    const grant = env.PUBLISHED_HTML ? await env.PUBLISHED_HTML.get(`grant:${user.id}`, "json").catch(() => null) : null;
    if (user.email) await keepBan(env.DB, user.email, banUntil(user, grant));
    await deleteAccountData(env, user);
    // one last email, so a deletion someone else did is noticed
    if (user.email) await accountNotice(env, user.email, "deleted");
    return json({ success: true });
  } catch (err) {
    return json({ error: (err && err.message) || "Could not delete account" }, 500);
  }
}
