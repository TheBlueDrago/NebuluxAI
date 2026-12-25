// The ticket a Nebulux Code cloud session carries. The site's server makes one when a session starts
// (functions/.../cloud-job.js); the background worker (workers/nebulux-cloud-jobs) hands it back with the question
// at functions/v1/cloud-chat.js, which checks it. It's signed with JOBS_KEY, the secret only our servers know, says
// which person and which session it's for, and stops working after 15 minutes.
import { sign, verify } from "./siteauth.js";

export const TICKET_MINUTES = 15;
const keyed = (env) => ({ SITE_AUTH_KEY: env.JOBS_KEY });

export const cloudTicket = (env, userId, jobId) => sign(keyed(env), { k: "cloud", u: userId, j: jobId, x: Math.floor(Date.now() / 1000) + TICKET_MINUTES * 60 });

export async function cloudTicketOk(env, ticket, userId) {
  if (!env.JOBS_KEY || !userId || typeof ticket !== "string") return false;
  const t = await verify(keyed(env), ticket);
  return !!t && t.k === "cloud" && t.u === userId && typeof t.x === "number";
}
