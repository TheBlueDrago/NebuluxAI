// Offline test: when a saved sign-in stops working (expired, signed out elsewhere, or the account was deleted), a
// public page (home, Terms, Privacy, Report, a published site or game...) reloads signed out instead of sending the
// visitor to the sign-in page; a private page (inside ProtectedRoute in src/App.jsx) still goes to sign-in and back.
// Run: node scripts/test-signedout.mjs
import { readFileSync } from "node:fs";
const assert = (c, m) => {
  if (!c) {
    console.error("FAIL", m);
    process.exitCode = 1;
  } else console.log("ok", m);
};
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8").replace(/\r\n/g, "\n");

// A fake browser for src/lib/signOut.js, opened on a page with a sign-in token in its address.
const store = new Map();
let went = null;
globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
globalThis.window = { location: { href: "https://nebuluxai.com/terms?access_token=abc&x=1", pathname: "/terms", search: "?access_token=abc&x=1", replace: (u) => (went = u) } };
const { signedOutHere, PRIVATE_PAGES, FIRST_PAGE } = await import(new URL("../src/lib/signOut.js", import.meta.url).href);
assert(FIRST_PAGE === "/terms?x=1", "it remembers the page the visit opened on, without the sign-in token (" + FIRST_PAGE + ")");

// first: the page the visit opened on; now: where the app is when the check fails (a saved sign-in may have moved
// the home page on to /chat already).
const visit = (first, now = first) => {
  store.set("base44_access_token", "old");
  store.set("bh-me", "{}");
  went = null;
  const [p, q] = now.split("?");
  window.location.pathname = p;
  window.location.search = q ? "?" + q : "";
  signedOutHere(first);
  return { went, cleared: !store.has("base44_access_token") && !store.has("bh-me") };
};
for (const p of ["/terms?x=1", "/privacy", "/report", "/safety", "/site/bakery", "/play/veck", "/showcase", "/contact"]) {
  const r = visit(p);
  assert(r.cleared && r.went === p, `${p}: reloads signed out (no sign-in needed)`);
}
{
  const r = visit("/", "/chat");
  assert(r.cleared && r.went === "/", "the home page: reloads signed out, even after a saved sign-in moved it on to /chat");
}
for (const p of ["/chat", "/chat/settings", "/billing", "/promo-success"]) {
  const r = visit(p);
  assert(r.cleared && r.went === "/login?returnTo=" + encodeURIComponent(p), `${p}: goes to sign-in and comes back`);
}

// The private pages are exactly App.jsx's routes inside ProtectedRoute.
const app = read("src/App.jsx");
const lines = app.split("\n");
const first = lines.findIndex((l) => l.trim().startsWith("<Route element={<ProtectedRoute"));
let depth = 0, last = -1;
for (let i = first; first >= 0 && i < lines.length; i++) {
  const l = lines[i].trim();
  if (l.startsWith("</Route>")) depth--;
  else if (l.startsWith("<Route") && !l.endsWith("/>")) depth++;
  if (depth === 0) { last = i; break; }
}
const start = first, end = last;
const inside = lines.slice(first, last + 1).join("\n"), outside = [...lines.slice(0, Math.max(first, 0)), ...lines.slice(last + 1)].join("\n");
const topInside = [...inside.matchAll(/<Route path="(\/[^"]*)"/g)].map((m) => m[1]);
const publicPaths = [...outside.matchAll(/<Route path="(\/[^"]*)"/g)].map((m) => m[1].replace(/:[a-z]+/gi, "x"));
assert(start > 0 && end > start && topInside.length >= 3 && topInside.every((p) => PRIVATE_PAGES.test(p)), "every private route counts as private (" + topInside.join(", ") + ")");
assert(publicPaths.length > 20 && publicPaths.every((p) => !PRIVATE_PAGES.test(p)), "no public route counts as private");
assert(/authError\.type === 'auth_required'\) \{\n\s*\/\/[^\n]*\n\s*signedOutHere\(\);/.test(app) && /import \{ signedOutHere \} from '@\/lib\/signOut';/.test(app), "App.jsx uses it when the saved sign-in stopped working");
