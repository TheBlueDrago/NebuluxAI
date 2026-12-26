// What goes with a published website or game when it's deleted (Vidish 2026-12-23). Deleting one used to
// delete only its record: who signed in to it, its form messages, secrets and connected domain stayed under
// the name, ready for whoever published with that name next. Used when an owner deletes a site or game
// (functions/api/[[path]].js) and when an account is deleted (accountdelete.js). For that name:
// - the stored page, except one an admin took down: that copy is the record of the take-down (reports.js);
// - who signed in to it with Google (siteauth.js), its form messages (inbox.js), its own Google sign-in app,
//   its variables and secrets (sitevars.js), its AI settings, the AI keys its owner added (siteaikeys.js) and its
//   connected domain (custom-domain.js);
// - its gallery spot, ratings, comments and play count, the products it sold (SiteProduct records), and the
//   saved safety checks Monitor shows.
// What stays: reports people sent about it (reports.js), and what was paid for on it (site-orders.js).
// "Unpublish" only hides a page and deletes nothing.
import { getRow, query } from "./db.js";
import { kvKey, ENTITY, ownerOf } from "./published.js";
import { isBlocked } from "./reports.js";
import { setShowcase } from "./showcase.js";
import { inboxKey } from "./inbox.js";
import { configKey, forgetVisitors } from "./siteauth.js";
import { varsKey } from "./sitevars.js";
import { forgetSiteKeys } from "./siteaikeys.js";
import { forgetItem } from "./reviews.js";
import { forgetPlays } from "./plays.js";
import { dropDomain } from "../functions/api/apps/6a8b5eb7787b8a4d6a18f662/functions/custom-domain.js";

const SYSTEM = { system: true };

// Is this record the only one behind its name, and is the name really its owner's? A row written with someone
// else's site name mustn't erase that site, and the owner's second row for a name keeps it in use.
// `rec` is the PublishedSite / PublishedGame row, before it's deleted. -> { kind, name } or null
export async function namedBy(env, kind, rec) {
  const name = String((rec && rec.name) || "").toLowerCase();
  if (!name || !env.PUBLISHED_HTML) return null;
  const same = await query(env.DB, ENTITY[kind], SYSTEM, { q: { name: rec.name } });
  if (same.some((r) => r.id !== rec.id && r.created_by_id === rec.created_by_id)) return null;
  return (await ownerOf(null, env.PUBLISHED_HTML, kind, name, same)) === rec.created_by_id ? { kind, name } : null;
}

// The same, for a delete call's address: "entities/PublishedSite/<id>".
export async function pageBehind(env, path) {
  const m = /^entities\/(PublishedSite|PublishedGame)\/([^/]+)$/.exec(String(path || ""));
  if (!m) return null;
  let id = "";
  try {
    id = decodeURIComponent(m[2]);
  } catch {
    return null;
  }
  const rec = await getRow(env.DB, m[1], id);
  return rec ? namedBy(env, m[1] === ENTITY.site ? "site" : "game", rec) : null;
}

export async function forgetPublished(env, { kind, name }) {
  const db = env.DB;
  const kv = env.PUBLISHED_HTML;
  const step = (p) => Promise.resolve(p).catch(() => null); // one failing step doesn't stop the others
  const takenDown = await isBlocked(kv, kind, name);
  if (!takenDown) {
    await step(kv.delete(kvKey(kind, name)));
    // KV's free plan has 1,000 deletes a day: these two are only there when Monitor checked the page.
    for (const key of [`review:${kind}:${name}`, `flag:${kind}:${name}`]) if ((await step(kv.get(key))) != null) await step(kv.delete(key));
  }
  if (kind === "site") {
    await step(forgetVisitors(db, name));
    await step(forgetSiteKeys(db, name));
    await step(db.prepare("DELETE FROM rows WHERE entity = 'SiteProduct' AND lower(json_extract(data, '$.siteName')) = ?").bind(name).run());
    for (const key of [inboxKey(name), configKey(name), varsKey(name), `siteai:${name}`]) await step(kv.delete(key));
    await step(dropDomain(env, name));
    await step(setShowcase(kv, name, null));
  } else {
    await step(forgetPlays(kv, name));
  }
  await step(forgetItem(db, kind, name));
}
