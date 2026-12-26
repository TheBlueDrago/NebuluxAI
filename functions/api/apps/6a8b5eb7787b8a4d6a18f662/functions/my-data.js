// "Download my data" (src/lib/myData.js): what the server keeps about the signed-in person's own account, put
// together by cloudflare-lib/mydata.js. POST -> { data }. Their own only: there's no way to ask for someone else's.
import { json } from "../../../../../cloudflare-lib/published.js";
import { currentUser, entitlement } from "../../../../../cloudflare-lib/credits.js";
import { allow, TOO_MANY } from "../../../../../cloudflare-lib/ratelimit.js";
import { accountData } from "../../../../../cloudflare-lib/mydata.js";

export async function onRequestPost({ request, env }) {
  try {
    const user = await currentUser(request);
    if (!user) return json({ error: "Please sign in." }, 401);
    if (!env.DB) return json({ error: "Your data can't be loaded right now. Try again later." }, 503);
    if (!(await allow(`my-data:${user.id}`, 6, 3600))) return json({ error: TOO_MANY }, 429);
    const ent = await entitlement(env.PUBLISHED_HTML, request, user).catch(() => null);
    return json({ data: await accountData(env, user, (ent && ent.plan) || "free") });
  } catch {
    return json({ error: "Your data can't be loaded right now. Try again later." }, 500);
  }
}
