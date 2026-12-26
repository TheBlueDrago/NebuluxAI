// Where a Nebulux Code cloud session asks the AI (owner 2026-12-25: "Say hi in one word." came back as "Something
// went wrong."). The background worker used to call /api/.../chatCompletion like the app does. It has no owner's
// pass, so while nebuluxai.com is down for maintenance it got the maintenance page instead of an answer, and every
// cloud session failed. /v1/ stays open then, so this door needs both the person's own sign-in and a ticket that
// our server signed for that person and that session a moment earlier (cloudflare-lib/cloudticket.js).
// Everything else is the normal AI: the same plan, usage limits, user agreement and safety rules.
import { onRequestPost as chatCompletion } from "../api/apps/6a8b5eb7787b8a4d6a18f662/functions/chatCompletion.js";
import { currentUser } from "../../cloudflare-lib/credits.js";
import { cloudTicketOk } from "../../cloudflare-lib/cloudticket.js";
import { json } from "../../cloudflare-lib/published.js";

export async function onRequestPost(context) {
  const { request, env } = context;
  const { ticket, ...body } = (await request.json().catch(() => null)) || {};
  const user = await currentUser(request);
  if (!user) return json({ error: "Please sign in to use the AI." }, 401);
  if (!(await cloudTicketOk(env, ticket, user.id))) return json({ error: "This cloud session ran out of time. Please send your message again." }, 403);
  const res = await chatCompletion({
    env,
    params: context.params,
    request: new Request(request.url, { method: "POST", headers: request.headers, body: JSON.stringify(body) }),
    waitUntil: (p) => context.waitUntil(p),
  });
  // The worker keeps only some parts of an answer. Which connected apps it read travels inside `credits`, which it does
  // keep: the page needs it so the chat's next messages stay with Cloudflare's AI (src/lib/chatHistory.js).
  if (!res.ok || !/json/.test(res.headers.get("content-type") || "") || /ndjson/.test(res.headers.get("content-type") || "")) return res;
  const d = await res.json().catch(() => null);
  return json(d && d.read ? { ...d, credits: { ...d.credits, read: d.read } } : d || { error: "Something went wrong." }, res.status);
}
