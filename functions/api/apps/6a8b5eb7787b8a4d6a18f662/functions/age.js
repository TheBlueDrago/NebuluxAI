// The birthday asked once after sign-in (cloudflare-lib/agegate.js):
//   { action: "get" } -> { needBirth, blocked }      { action: "set", birth: "YYYY-MM-DD" } -> { ok, blocked }
// Under 13 (owner + Vidish 2026-12-23): the account and its information are deleted at once
// (cloudflare-lib/accountdelete.js), the email address is kept only as a scrambled code for 12 months
// (cloudflare-lib/childblock.js), and the answer is { removed: true, message }.
import { json } from "../../../../../cloudflare-lib/published.js";
import { currentUser } from "../../../../../cloudflare-lib/credits.js";
import { allow, TOO_MANY } from "../../../../../cloudflare-lib/ratelimit.js";
import { ageStatus, setBirth } from "../../../../../cloudflare-lib/agegate.js";
import { deleteAccountData } from "../../../../../cloudflare-lib/accountdelete.js";
import { blockChild, CHILD_REMOVED_MESSAGE } from "../../../../../cloudflare-lib/childblock.js";

async function removeChild(env, user) {
  if (user.email) await blockChild(env.DB, user.email);
  await deleteAccountData(env, user);
  return { removed: true, message: CHILD_REMOVED_MESSAGE };
}

export async function onRequestPost({ request, env }) {
  try {
    const user = await currentUser(request);
    if (!user) return json({ error: "Unauthorized" }, 401);
    const body = await request.json().catch(() => ({}));
    if (body.action === "set") {
      if (!(await allow(`age:${user.id}`, 5, 600))) return json({ error: TOO_MANY }, 429);
      const r = await setBirth(env.DB, user.id, String(body.birth || ""));
      if (r.error) return json(r, 400);
      return json(r.blocked ? await removeChild(env, user) : r);
    }
    const s = await ageStatus(env.DB, user.id);
    // an under-13 birthday saved before this rule: the same deletion now
    return json(s.blocked ? await removeChild(env, user) : s);
  } catch (err) {
    return json({ error: (err && err.message) || "Something went wrong." }, 500);
  }
}
