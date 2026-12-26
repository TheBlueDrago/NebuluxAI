// Admins only: one email to every active account (signed in and confirmed, not removed, not
// banned or blocked), sent with Resend from support@nebuluxai.com (RESEND_API_KEY secret).
// { action: "preview", id }            -> { count, sample }  (who would get it; nothing sent)
// { action: "send", id, subject, text } -> { sent, failed }  (each address gets announcement `id` once)
// KV (PUBLISHED_HTML): announce:<id>:<userId> = 1 once sent, so running it again never repeats.
// The US CAN-SPAM law: each one ends with a link that stops them in one click, no sign-in
// (functions/unsubscribe.js, cloudflare-lib/optout.js), with the List-Unsubscribe headers mail apps show
// as their own Unsubscribe button, and with Nebulux LLC's postal address (POSTAL_ADDRESS in
// src/lib/company.js, or a Cloudflare variable of that name: nothing is sent without it). People who unsubscribed are skipped.
import { json, base44 } from "../../../../../cloudflare-lib/published.js";
import { currentUser } from "../../../../../cloudflare-lib/credits.js";
import { blockedBy, unverified } from "../../../../../cloudflare-lib/bans.js";
import { sendEmail } from "../../../../../cloudflare-lib/mail.js";
import { optoutUrl, optedOut } from "../../../../../cloudflare-lib/optout.js";
import { POSTAL_ADDRESS } from "../../../../../src/lib/company.js";

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function recipients(request, kv, db) {
  const users = (await base44(request, "GET", "entities/User?limit=5000").catch(() => [])) || [];
  const removed = new Set(((await kv.get("removed-users", "json")) || []).map((r) => r.userId));
  const unsubscribed = db ? await optedOut(db) : new Set();
  const out = [];
  const seen = new Set();
  for (const u of users) {
    const email = String((u && u.email) || "").trim().toLowerCase();
    if (!u || !u.id || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || seen.has(email)) continue;
    if (u.removed === true || removed.has(u.id) || unverified(u)) continue;
    const grant = await kv.get(`grant:${u.id}`, "json").catch(() => null);
    if (blockedBy(u, grant) || (grant && grant.removed)) continue;
    if (await kv.get(`removed-email:${email}`)) continue;
    if (unsubscribed.has(email)) continue;
    seen.add(email);
    out.push({ id: u.id, email });
  }
  return out;
}

export async function onRequestPost(context) {
  const { request, env } = context;
  const kv = env.PUBLISHED_HTML;
  try {
    const user = await currentUser(request);
    if (!user || user.role !== "admin") return json({ error: "Admins only." }, 403);
    const body = await request.json().catch(() => ({}));
    const id = String(body.id || "").replace(/[^a-z0-9-]/gi, "").slice(0, 40);
    if (!id) return json({ error: "Give the announcement an id." }, 400);
    const list = await recipients(request, kv, env.DB);

    if (body.action === "preview") {
      let already = 0;
      for (const r of list) if (await kv.get(`announce:${id}:${r.id}`)) already++;
      return json({ count: list.length, alreadySent: already, sample: list.slice(0, 5).map((r) => r.email.replace(/^(.{2}).*(@.*)$/, "$1•••$2")) });
    }

    if (body.action === "send") {
      if (!env.RESEND_API_KEY) return json({ error: "Email isn't set up (RESEND_API_KEY)." }, 503);
      const postal = String(env.POSTAL_ADDRESS || POSTAL_ADDRESS || "").trim();
      if (!postal) return json({ error: "Add Nebulux LLC's postal address first (POSTAL_ADDRESS in src/lib/company.js): the US CAN-SPAM law requires it in emails like this." }, 503);
      if (!env.DB) return json({ error: "The database isn't connected, so the unsubscribe links can't be made." }, 503);
      const origin = new URL(request.url).origin;
      const subject = String(body.subject || "").slice(0, 150);
      const text = String(body.text || "").slice(0, 5000);
      if (!subject || !text) return json({ error: "Subject and text are needed." }, 400);
      let sent = 0;
      let failed = 0;
      let stopped = false;
      for (const r of list) {
        const key = `announce:${id}:${r.id}`;
        if (await kv.get(key)) continue;
        const stop = await optoutUrl(env.DB, origin, r.id);
        const footer = `You're getting this because you have a Nebulux AI account.\nStop these emails (one click, no sign-in): ${stop}\nNebulux LLC, ${postal}`;
        const res = await sendEmail(env, {
          to: r.email,
          subject,
          text: `${text}\n\nNebulux AI\n\n--\n${footer}`,
          kind: "announce",
          headers: { "List-Unsubscribe": `<${stop}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
        });
        // Today's share of the emails is used (sign-up codes keep the rest): the others get it tomorrow.
        if (res.full) {
          stopped = true;
          break;
        }
        if (res.ok) {
          sent++;
          await kv.put(key, "1");
        } else failed++;
        await wait(600); // Resend allows about 2 emails a second
      }
      return json({ sent, failed, total: list.length, ...(stopped ? { stopped: "Stopped at today's email limit. Send it again tomorrow: people who already got it are skipped." } : {}) });
    }
    return json({ error: "Unknown action." }, 400);
  } catch (err) {
    return json({ error: (err && err.message) || "Something went wrong." }, 500);
  }
}
