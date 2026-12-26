// Website Designer → Dashboard → AI: let visitors of your published site chat with an AI (functions/v1/site-chat.js).
// It answers with one of the owner's own AI keys (Dashboard → AI API, site-ai-keys.js), or with Nebulux AI paid from
// their prepaid API balance. Owner (or admin) only; the keys' names only for the owner.
//   { site }  -> { on, using, model, instructions, mine, keys: [...], billing: { agreed, useApi, balanceText } }
//               using: the id of the own key that answers, or null for Nebulux AI
//   { site, action: "set", on, model, instructions, source? } -> same   (source: "nebulux" stops using an own key)
import { json, badName, siteOwner, refuseBlocked } from "../../../../../cloudflare-lib/published.js";
import { currentUser } from "../../../../../cloudflare-lib/credits.js";
import { account, dollars } from "../../../../../cloudflare-lib/apibilling.js";
import { keysOf, shownKey } from "../../../../../cloudflare-lib/siteaikeys.js";

const MODELS = ["nebulux-ai", "galaxy", "space", "nebula"];

export async function onRequestPost({ request, env }) {
  const kv = env.PUBLISHED_HTML;
  const user = await currentUser(request);
  if (!user) return json({ error: "Please sign in." }, 401);
  const body = await request.json().catch(() => ({}));
  const site = String(body.site || "").trim().toLowerCase();
  if (!site || badName("site", site)) return json({ error: "Unknown site." }, 400);
  const { owner, refuse, status } = await siteOwner(request, kv, site, user);
  if (refuse) return json({ error: refuse }, status);
  const key = `siteai:${site}`;
  let cfg = (await kv.get(key, "json").catch(() => null)) || { on: false, model: "nebulux-ai", instructions: "" };
  if (body.action === "set") {
    const refused = await refuseBlocked(env, user);
    if (refused) return refused;
    const a = env.DB ? await account(env.DB, owner) : { agreedAt: null };
    const toNebulux = body.source === "nebulux" && !!cfg.keyId;
    const keyId = body.source === "nebulux" ? null : cfg.keyId || null;
    let on = !!body.on;
    if (on && !keyId && !a.agreedAt) {
      if (!toNebulux) return json({ error: "Agree to API billing on the Nebulux Platform (nebuluxai.com/api) first, or use your own AI key." }, 400);
      on = false; // picked Nebulux AI instead of their key, but there's no balance to pay from yet
    }
    cfg = {
      on,
      model: MODELS.includes(body.model) ? body.model : "nebulux-ai",
      instructions: String(body.instructions || "").slice(0, 2000),
      owner, // the account that pays
      ...(keyId ? { keyId } : {}),
      at: new Date().toISOString(),
    };
    await kv.put(key, JSON.stringify(cfg));
  }
  const a = env.DB ? await account(env.DB, owner) : { balances: {} };
  const m = cfg.model || "nebulux-ai";
  const mine = owner === user.id;
  const keys = mine && env.DB ? (await keysOf(env.DB, site, owner)).map((r) => shownKey(r)) : [];
  return json({ on: !!cfg.on, using: cfg.keyId || null, model: m, instructions: cfg.instructions || "", mine, keys, billing: { agreed: !!a.agreedAt, useApi: !!a.useApi, balanceText: "$" + dollars((a.balances || {})[m] || 0) } });
}
