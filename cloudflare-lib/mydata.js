// "Download my data" (Settings, Security): everything Nebulux AI's server keeps about one account that the app
// doesn't already load for it. Only ever the signed-in person's own rows (functions/my-data.js). Other people show
// only as the username they chose, and no codes, tokens or keys are ever in it. One part that fails is noted in
// the file instead of stopping the rest.
import { chosenName } from "./username.js";
import { getRow } from "./db.js";
import { listMessages } from "./contact.js";
import { readPool, poolView, limitsFor } from "./creditSession.js";
import { usageCreditsView } from "./usageCredits.js";
import { readTeam } from "./teams.js";
import { COMPANIES, isCompany } from "./aiCompanies.js";

const MAX_MESSAGES = 5000;
const when = (v) => {
  const t = typeof v === "number" ? v : Date.parse(v || "");
  return t > 0 ? new Date(t).toISOString() : undefined;
};
const parsed = (s) => {
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
};

export async function accountData(env, user, plan) {
  const db = env.DB, kv = env.PUBLISHED_HTML, me = user.id;
  const out = {};
  // A table is made the first time it's used, so one that isn't there yet is simply empty.
  const all = async (sql, ...args) => {
    try {
      return (await db.prepare(sql).bind(...args).all()).results || [];
    } catch (e) {
      if (/no such table/i.test(String((e && e.message) || e))) return [];
      throw e;
    }
  };
  const one = async (sql, ...args) => (await all(sql, ...args))[0] || null;
  const names = new Map();
  const nameOf = async (id) => {
    if (!names.has(id)) names.set(id, chosenName(await getRow(db, "User", id).catch(() => null)) || "Player");
    return names.get(id);
  };
  const part = async (name, load) => {
    try {
      out[name] = await load();
    } catch {
      out[name] = { error: "Couldn't load this part right now. Try again later." };
    }
  };

  await part("birthday", async () => (await one("SELECT birth FROM user_ages WHERE user_id = ?", me))?.birth || null);
  await part("userAgreement", async () => {
    const t = await kv.get(`terms:${me}`, "json");
    return t ? { acceptedVersion: t.version, at: t.at } : null;
  });
  await part("usageLimits", async () => {
    const v = poolView(await readPool(db, me, plan), limitsFor(plan));
    return { fiveHours: { used: v.session.used, limit: v.session.limit }, week: { used: v.week.used, limit: v.week.limit } };
  });
  await part("usageCredits", async () => {
    const v = await usageCreditsView(db, me);
    return { balanceDollars: v.balance, dailyLimitDollars: v.dailyLimit };
  });
  await part("sharedChats", async () =>
    (await all("SELECT id, kind, title, messages, created_at FROM chat_shares WHERE owner_id = ? ORDER BY created_at", me)).map((s) => ({
      address: `https://nebuluxai.com/share/${s.id}`, title: s.title, kind: s.kind, sharedAt: s.created_at, messages: parsed(s.messages) || [],
    }))
  );
  await part("friends", async () => {
    const rows = await all("SELECT a, b, status, at FROM friends WHERE a = ? OR (b = ? AND status = 'asked')", me, me);
    const list = [];
    for (const r of rows) {
      const mine = r.a === me;
      list.push({ name: await nameOf(mine ? r.b : r.a), status: r.status === "friends" ? "friends" : mine ? "you asked" : "they asked", since: when(r.at) });
    }
    return list;
  });
  await part("friendMessages", async () => {
    const rows = await all("SELECT a, b, text, at FROM dms WHERE a = ? OR b = ? ORDER BY id DESC LIMIT ?", me, me, MAX_MESSAGES);
    const list = [];
    for (const m of rows.reverse()) list.push({ with: await nameOf(m.a === me ? m.b : m.a), from: m.a === me ? "you" : "them", text: m.text, at: when(m.at) });
    return list;
  });
  await part("avatar", async () => parsed((await one("SELECT data FROM avatars WHERE user_id = ?", me))?.data || "null"));
  await part("stardust", async () => {
    const w = await one("SELECT nebux, owned FROM wallets WHERE user_id = ?", me);
    return w ? { balance: w.nebux, items: parsed(w.owned) || [] } : null;
  });
  await part("lastPlayed", async () => {
    const p = await one("SELECT game, at FROM presence WHERE user_id = ?", me);
    return p ? { game: p.game || null, at: when(p.at) } : null;
  });
  await part("ratings", async () => (await all("SELECT kind, item, stars, at FROM ratings WHERE user_id = ? ORDER BY at", me)).map((r) => ({ ...r, at: when(r.at) })));
  await part("comments", async () => (await all("SELECT kind, item, text, at FROM comments WHERE user_id = ? ORDER BY at", me)).map((r) => ({ ...r, at: when(r.at) })));
  await part("messagesToUs", async () => {
    const e = String(user.email || "").trim().toLowerCase();
    return (await listMessages(kv))
      .filter((m) => m.userId === me || (e && String(m.email || "").trim().toLowerCase() === e))
      .map((m) => ({ topic: m.topic, message: m.message, at: m.at }));
  });
  await part("signedInDevices", async () => (await all("SELECT first_at, last_at FROM known_devices WHERE user_id = ? ORDER BY first_at", me)).map((d) => ({ firstSeen: d.first_at, lastSeen: d.last_at })));
  await part("connectedApps", async () => (await all("SELECT provider, email, at FROM orbit_connections WHERE user_id = ?", me)).map((c) => ({ app: c.provider, account: c.email || undefined, connectedAt: when(c.at) })));
  await part("whatsapp", async () => {
    const w = await one("SELECT last_in, hist FROM whatsapp_links WHERE user_id = ?", me);
    return w ? { linked: true, lastMessageAt: when(w.last_in), recentMessages: parsed(w.hist) || [] } : null;
  });
  await part("team", async () => {
    const t = await readTeam(kv, me);
    return t && (t.memberEmails || []).length ? { invited: t.memberEmails } : null;
  });
  await part("api", async () => {
    const keys = await all("SELECT name, prefix, created_at, last_used, uses, revoked FROM api_keys WHERE user_id = ? ORDER BY created_at", me);
    const ledger = await all("SELECT at, kind, model, amount, note FROM api_ledger WHERE user_id = ? ORDER BY id DESC LIMIT 1000", me);
    const balances = await all("SELECT model, balance FROM api_balance WHERE user_id = ?", me);
    if (!keys.length && !ledger.length && !balances.length) return null;
    return {
      keys: keys.map((k) => ({ name: k.name, startsWith: k.prefix, createdAt: k.created_at, lastUsed: k.last_used, uses: k.uses, deleted: !!k.revoked })),
      balances: balances.map((b) => ({ ai: b.model, dollars: (Number(b.balance) || 0) / 100000 })),
      history: ledger.map((l) => ({ at: l.at, what: l.kind, ai: l.model, dollars: (Number(l.amount) || 0) / 100000, note: l.note })),
    };
  });
  // The AI keys they added to their websites (siteaikeys.js): what the dashboard shows, never the key.
  await part("websiteAiKeys", async () =>
    (await all("SELECT site, name, company, base, model, last4, added, used FROM site_ai_keys WHERE user_id = ? ORDER BY site, added", me)).map((k) => ({
      website: `${k.site}.nebuluxai.com`, name: k.name, company: k.company === "other" || !isCompany(k.company) ? k.base : COMPANIES[k.company].name, model: k.model || undefined,
      lastFourCharacters: k.last4 || undefined, added: k.added, lastUsed: k.used || undefined,
    }))
  );
  return out;
}
