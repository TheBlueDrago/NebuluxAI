// Website Designer → Dashboard → AI API: the owner's own AI keys for one website, each with a name
// (cloudflare-lib/siteaikeys.js has how they're kept and used). Only the website's owner: an admin can't see, use or
// change someone's keys either. A key goes in and never comes out: every answer has only its name, company, model and
// last four characters.
//   { site }                                           -> { on, using, keys: [...] }
//   { site, action: "add", name, company, key, url }   -> same, and { added, models }   (checked with the company first)
//   { site, action: "replace", id, key }               -> same, and { models }          (a new key under the same name)
//   { site, action: "models", id }                     -> { models: [{ id, name }] }
//   { site, action: "set", id, name | model | daily }  -> same as the list
//   { site, action: "test", id }                       -> same, and { said } (one short real question)
//   { site, action: "use", id }                        -> same, and { said }: tested, then it answers visitors
//   { site, action: "stop" }                           -> same: visitors get no answers until it's turned on again
//   { site, action: "delete", id }                     -> same
import { json, badName, siteOwner, refuseBlocked } from "../../../../../cloudflare-lib/published.js";
import { currentUser } from "../../../../../cloudflare-lib/credits.js";
import { allow, TOO_MANY } from "../../../../../cloudflare-lib/ratelimit.js";
import { isCompany, MAX_KEYS } from "../../../../../cloudflare-lib/aiCompanies.js";
import {
  keysOf, keyRow, shownKey, readKey, checkKey, openKey, addKey, replaceKey, deleteKey, setField, tooMany,
  cleanName, cleanModel, nameError, freeName, problemText, askWithKey,
} from "../../../../../cloudflare-lib/siteaikeys.js";

const TEST = { system: "Someone is checking that you work. Answer with one short, friendly sentence.", turns: [{ role: "user", content: "Say hello." }] };

export async function onRequestPost({ request, env }) {
  const kv = env.PUBLISHED_HTML, db = env.DB;
  const user = await currentUser(request);
  if (!user) return json({ error: "Please sign in." }, 401);
  const body = await request.json().catch(() => ({}));
  const site = String(body.site || "").trim().toLowerCase();
  if (!site || badName("site", site)) return json({ error: "Unknown site." }, 400);
  try {
    const { owner, refuse, status } = await siteOwner(request, kv, site, user);
    if (refuse) return json({ error: refuse }, status);
    if (owner !== user.id) return json({ error: "Only the website's owner can see and change its AI keys." }, 403);
    if (!db) return json({ error: "Keys can't be saved right now. Try again later." }, 503);

    const cfgKey = `siteai:${site}`;
    let cfg = (await kv.get(cfgKey, "json").catch(() => null)) || { on: false, model: "nebulux-ai", instructions: "" };
    const save = async (patch) => {
      cfg = { ...cfg, ...patch, owner, at: new Date().toISOString() };
      await kv.put(cfgKey, JSON.stringify(cfg));
    };
    const view = async (more = {}, code = 200) => json({ on: !!cfg.on, using: cfg.keyId || null, keys: (await keysOf(db, site, owner)).map((r) => shownKey(r)), ...more }, code);
    const action = String(body.action || "");
    if (!action) return view();

    // A blocked account can still turn its AI off and delete its keys.
    const refused = ["stop", "delete"].includes(action) ? null : await refuseBlocked(env, user);
    if (refused) return refused;
    // What talks to an AI company is limited, so nobody can use this to try out a pile of keys.
    if (["add", "replace", "models", "test", "use"].includes(action) && !(await allow(`aikeys:${user.id}`, 40, 3600))) return json({ error: TOO_MANY }, 429);

    if (action === "add") {
      const rows = await keysOf(db, site, owner);
      if (tooMany(rows)) return json({ error: `A website can have up to ${MAX_KEYS} AI keys. Delete one first.` }, 400);
      const k = readKey({ key: body.key, company: body.company, url: body.url });
      if (k.error) return json({ error: k.error, company: k.company }, 400);
      const name = cleanName(body.name) || freeName(k.company, rows);
      const wrong = nameError(name, rows, k.key);
      if (wrong) return json({ error: wrong }, 400);
      const check = await checkKey(k);
      if (!check.ok) return json({ error: problemText(check.why, k.company).replace("then press New key", "then paste that one") }, 400);
      const added = await addKey(env, { site, owner, name, ...k });
      return view({ added, models: check.models });
    }

    if (action === "stop") {
      if (cfg.on) await save({ on: false });
      return view();
    }

    const row = await keyRow(db, site, owner, body.id);
    if (!row || !isCompany(row.company)) return json({ error: "That key isn't here any more." }, 404);

    if (action === "delete") {
      await deleteKey(db, row);
      // Never quietly switched to the owner's API balance: without its key the website's AI is off.
      if (cfg.keyId === row.id) await save({ on: false, keyId: null });
      return view();
    }
    if (action === "set") {
      if ("name" in body) {
        const name = cleanName(body.name);
        if (!name) return json({ error: "Type a name for the key." }, 400);
        const wrong = nameError(name, (await keysOf(db, site, owner)).filter((r) => r.id !== row.id));
        if (wrong) return json({ error: wrong }, 400);
        await setField(db, row, "name", name);
      } else if ("model" in body) {
        const model = cleanModel(body.model);
        if (!model) return json({ error: "Pick a model, or type its exact name." }, 400);
        await setField(db, row, "model", model);
      } else if ("daily" in body) {
        await setField(db, row, "daily", body.daily);
      }
      return view();
    }
    if (action === "replace") {
      const k = readKey({ key: body.key, company: row.company, url: row.base || "" });
      if (k.error) return json({ error: k.company ? k.error.replace(/ Pick .*$/, " Add it as a new key instead.") : k.error }, 400);
      const check = await checkKey(k);
      if (!check.ok) return json({ error: problemText(check.why, row.company).replace("then press New key", "then paste that one") }, 400);
      await replaceKey(env, row, k.key);
      return view({ models: check.models });
    }
    if (action === "models") {
      const key = await openKey(env, row);
      const check = key ? await checkKey({ company: row.company, base: row.base, key }) : { why: "open" };
      return check.ok ? json({ models: check.models }) : json({ error: problemText(check.why, row.company) }, 400);
    }
    if (action === "test" || action === "use") {
      if (!row.model) return json({ error: "Pick a model first." }, 400);
      const a = await askWithKey(env, row, TEST);
      if (!a.text) return view({ error: problemText(a.why, row.company, row.model) }, 400);
      if (action === "use" && !(cfg.on && cfg.keyId === row.id)) await save({ on: true, keyId: row.id });
      return view({ said: a.text.slice(0, 300) });
    }
    return json({ error: "Unknown action." }, 400);
  } catch {
    // Never what went wrong inside: it could have part of a key in it.
    return json({ error: "Something went wrong. Please try again." }, 500);
  }
}
