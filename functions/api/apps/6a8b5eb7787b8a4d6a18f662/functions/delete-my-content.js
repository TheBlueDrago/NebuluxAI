// Called by Profile → Delete account just before delete-account (which deletes the rest too, so this is
// only the first step). Removes what the account made that lives elsewhere: its published sites and games
// (records, stored HTML and everything kept under their names) and its game draft (cloudflare-lib/accountdelete.js,
// pagecleanup.js). Pages an admin took down keep their stored HTML as a record of the take-down.
// -> { ok, sites, games }
import { json } from "../../../../../cloudflare-lib/published.js";
import { currentUser } from "../../../../../cloudflare-lib/credits.js";
import { deletePublished } from "../../../../../cloudflare-lib/accountdelete.js";

export async function onRequestPost(context) {
  const { request, env } = context;
  const kv = env.PUBLISHED_HTML;
  try {
    const user = await currentUser(request);
    if (!user) return json({ error: "Please sign in." }, 401);
    const done = await deletePublished(env, user.id);
    if (kv) await kv.delete(`draft:${user.id}`);
    return json({ ok: true, sites: done.site, games: done.game });
  } catch (err) {
    return json({ error: `Couldn't remove your sites and games: ${(err && err.message) || "unknown error"}. Your account was not deleted.` }, 500);
  }
}
