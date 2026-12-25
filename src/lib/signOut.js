// Signing out on this site. Base44's own logout (base44.auth.logout) sends the browser to
// blackhole-ai.base44.app to clear its cookies, and Base44 then ignores where to come back to
// and leaves people on its old copy of the app. This site signs in with a token saved in the
// browser (no cookies: the /api proxy passes none), so removing that token is signing out.
// "bh-me" is who was signed in (lib/AuthContext.jsx), kept to open the app faster.
// "nx-plan" is the plan they had (lib/planMemory.js).
const TOKEN_KEYS = ["base44_access_token", "token", "bh-me", "nx-plan"];

export function clearSignIn() {
  for (const key of TOKEN_KEYS) {
    try {
      localStorage.removeItem(key);
    } catch {
      // Storage blocked: nothing saved.
    }
  }
}

// A full page load (not a router move) so nothing from the old session stays in memory. Signing
// out lands on the homepage.
export function signOut(to = "/") {
  // Tell the server first, so this sign-in can't be used again even if it was copied
  // (cloudflare-lib/auth.js "logout"). keepalive lets it finish while the page changes.
  try {
    const token = localStorage.getItem("base44_access_token");
    if (token) {
      fetch("/api/apps/6a8b5eb7787b8a4d6a18f662/auth/logout", {
        method: "POST",
        keepalive: true,
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: "{}",
      }).catch(() => {});
    }
  } catch {
    // Storage blocked: nothing saved, nothing to cancel.
  }
  clearSignIn();
  window.location.replace(to);
}

// The saved sign-in stopped working (expired or revoked): go to this site's sign-in page and
// come back here afterwards. On a sign-in page already, just reload without the old token.
export function signInAgain() {
  clearSignIn();
  const { pathname, search } = window.location;
  if (/^\/(login|register|forgot-password|reset-password)(\/|$)/.test(pathname)) window.location.replace(pathname + search);
  else window.location.replace("/login?returnTo=" + encodeURIComponent(pathname + search));
}

// The pages that need a sign-in (App.jsx's routes inside ProtectedRoute). Everything else is public.
export const PRIVATE_PAGES = /^\/(chat|billing|promo-success)(\/|$)/;
// The page this visit opened on. The sign-in check runs once, when the app opens, and a saved "who was signed in"
// may already have moved the home page on to /chat by the time it fails. A sign-in token in the address is left out.
export const FIRST_PAGE = (() => {
  try {
    const u = new URL(window.location.href);
    u.searchParams.delete("access_token");
    u.searchParams.delete("clear_access_token");
    return u.pathname + u.search;
  } catch {
    return "/";
  }
})();
// The saved sign-in stopped working while the app was opening (expired, signed out on another device, or the
// account was deleted). If the visit opened on a public page (the home page, Terms, Privacy, Report, a published
// site or game...), reload it signed out, so nobody needs to sign in to read it. On a private page, sign in and
// come back.
export function signedOutHere(first = FIRST_PAGE) {
  if (PRIVATE_PAGES.test(first.split("?")[0])) return signInAgain();
  clearSignIn();
  window.location.replace(first);
}
