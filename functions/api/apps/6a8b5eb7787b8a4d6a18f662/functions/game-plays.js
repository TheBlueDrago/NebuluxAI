// Play counts recorded in KV since plays moved off Base44 (cloudflare-lib/plays.js).
// -> { plays: { <game>: count } }. The Games page adds these to PublishedGame.plays.
// `totals` is the number to show and rank by: Base44's frozen count plus these (see
// totalPlays); the games' own plays field isn't trusted any more.
import { json, base44 } from "../../../../../cloudflare-lib/published.js";
import { readPlays, totalPlays } from "../../../../../cloudflare-lib/plays.js";
import { readTakenDown } from "../../../../../cloudflare-lib/reports.js";
import { offlineAmong } from "../../../../../cloudflare-lib/pagesource.js";
import { offlineOwners } from "../../../../../cloudflare-lib/bans.js";

export async function onRequest(context) {
  const { request, env } = context;
  const kv = env.PUBLISHED_HTML;
  const all = await readPlays(kv);
  const plays = {};
  for (const [name, g] of Object.entries(all)) plays[name] = (g && g.count) || 0;
  const games = () => base44(request, "GET", "entities/PublishedGame?limit=1000");
  const totals = await totalPlays(kv, games);
  // Games an admin took down, for the lists to leave out.
  const takenDown = new Set((await readTakenDown(kv)).game || []);
  // And the games of a suspended or banned account (the games are only looked through when there is one).
  if ((await offlineOwners(kv)).size) {
    const rows = (await games().catch(() => [])) || [];
    const off = await offlineAmong(kv, rows.map((g) => g.created_by_id));
    for (const g of rows) if (off.has(g.created_by_id)) takenDown.add(g.name);
  }
  return json({ plays, totals, takenDown: [...takenDown] });
}
