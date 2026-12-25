// /unsubscribe?u=<account id>&t=<token>: stop Nebulux AI's announcement emails (cloudflare-lib/optout.js).
// Opening the link shows a page with one button, so a mail program that opens links to check them can't
// unsubscribe anyone by itself. The button (a POST) stops them at once, with no sign-in. Mail apps' own
// "Unsubscribe" (the List-Unsubscribe-Post header, RFC 8058) POSTs here too and works in one click.
// Emails about the account itself (sign-in codes, password resets, security notes) still come.
import { tokenOk, optOut, emailOfUser } from "../cloudflare-lib/optout.js";
import { allow } from "../cloudflare-lib/ratelimit.js";

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function page(title, body, status = 200) {
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)} | Nebulux AI</title><link rel="icon" href="/favicon-64.png"><style>:root{color-scheme:dark}body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#05040f;color:#e2e8f0;font:16px/1.55 system-ui,sans-serif}main{max-width:440px;margin:24px;padding:28px;border-radius:16px;background:#0f0d24;border:1px solid #2a2550}h1{margin:0 0 10px;font-size:22px}p{margin:0 0 14px;color:#cbd5e1}button{font:inherit;font-weight:600;padding:12px 20px;border:0;border-radius:10px;background:#4f46e5;color:#fff;cursor:pointer}button:hover{background:#4338ca}button:focus-visible{outline:3px solid #a5b4fc;outline-offset:2px}a{color:#a5b4fc}</style></head><body><main>${body}</main></body></html>`;
  return new Response(html, { status, headers: { "content-type": "text/html;charset=UTF-8", "cache-control": "no-store", "x-robots-tag": "noindex", "referrer-policy": "no-referrer" } });
}

const BAD = () => page("Link not valid", "<h1>This link isn't valid</h1><p>It may have been cut off when it was copied. Open the link at the bottom of the email again.</p>", 400);

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const u = url.searchParams.get("u") || "", t = url.searchParams.get("t") || "";
  if (!env.DB || !(await tokenOk(env.DB, u, t))) return BAD();
  return page(
    "Stop announcement emails",
    `<h1>Stop announcement emails?</h1><p>You won't get emails with news about Nebulux AI any more. Emails about your account, like sign-in codes and password resets, still come.</p><form method="post" action="/unsubscribe?u=${encodeURIComponent(u)}&amp;t=${encodeURIComponent(t)}"><button type="submit">Stop these emails</button></form>`
  );
}

export async function onRequestPost({ request, env }) {
  const url = new URL(request.url);
  const u = url.searchParams.get("u") || "", t = url.searchParams.get("t") || "";
  const ip = request.headers.get("cf-connecting-ip") || "unknown";
  if (!(await allow(`unsub:${ip}`, 30, 3600))) return page("Too many tries", "<h1>Too many tries</h1><p>Please wait a little and try again.</p>", 429);
  if (!env.DB || !(await tokenOk(env.DB, u, t))) return BAD();
  const email = await emailOfUser(env.DB, u);
  // An account that no longer exists gets no announcements anyway (they only go to accounts).
  if (email) await optOut(env.DB, email);
  return page("Unsubscribed", "<h1>Done</h1><p>You won't get announcement emails from Nebulux AI any more. Emails about your account, like sign-in codes, still come.</p><p><a href=\"/\">Go to Nebulux AI</a></p>");
}
