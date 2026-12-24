// Offline test for Enterprise applications (cloudflare-lib/enterprise.js).
// Run: node scripts/test-enterprise.mjs
const R = new URL("../", import.meta.url).pathname;
const { validateApplication, quoteFor, warningsFor } = await import(R + "cloudflare-lib/enterprise.js");
const assert = (c, m) => {
  if (!c) {
    console.error("FAIL", m);
    process.exitCode = 1;
  } else console.log("ok", m);
};
const good = {
  orgName: "Acme Bakery LLC", entityType: "llc", region: "Texas", regNumber: "12-3456789", website: "acmebakery.com",
  contactName: "Sam Lee", role: "Owner", workEmail: "sam@acmebakery.com", phone: "512-555-0100", seats: 8, useCase: "Websites", confirm: true,
};

assert(!validateApplication(good).error, "a complete application from a registered business is accepted");
assert(validateApplication({ ...good, confirm: false }).error, "the applicant must confirm the business is registered");
assert(validateApplication({ ...good, regNumber: "" }).error, "a registration number or EIN is required");
assert(validateApplication({ ...good, entityType: "myself" }).error, "only real business types are accepted");
assert(validateApplication({ ...good, seats: 1 }).error, "an organization needs at least 2 seats");
assert(validateApplication({ ...good, workEmail: "nope" }).error, "a work email is required");

const q = quoteFor(8);
assert(q.monthly === 240, "8 seats: $30 a seat a month");
assert(quoteFor(8, 30).pricePerSeat === 21, "with the new-member offer: 30% off ($21 a seat)");
assert(quoteFor(10).pricePerSeat === 25 && quoteFor(24).pricePerSeat === 25 && quoteFor(25).pricePerSeat === 20 && quoteFor(5000).pricePerSeat === 20, "more seats cost less: $25 from 10, $20 from 25");
assert(q.credits.ai === 800 && q.credits.aiCode === 600 && q.credits.galaxy5 === 400 && q.credits.space5 === 200, "credits are 100/75/50/25 per seat");

assert(warningsFor(validateApplication(good).app).length === 0, "a company email matching the website raises no warnings");
assert(warningsFor({ ...good, workEmail: "sam@gmail.com" }).some((w) => /personal email/.test(w)), "a personal email is pointed out");
assert(warningsFor({ ...good, workEmail: "sam@other.com" }).some((w) => /doesn't match/.test(w)), "an email from another domain is pointed out");

// ---- Enterprise is PAUSED (Vidish 2026-12-23) until ENTERPRISE_ON in cloudflare-lib/payments.js is true ----
{
  const fs = await import("node:fs");
  const read = (f) => fs.readFileSync(new URL("../" + f, import.meta.url), "utf8");
  const P = await import(R + "cloudflare-lib/payments.js");
  const E = await import(R + "cloudflare-lib/enterprise.js");
  assert(P.ENTERPRISE_ON === false, "Enterprise is paused (ENTERPRISE_ON is false)");

  // A fake KV and a fake sign-in (currentUser asks /entities/User/me; purchases come back empty).
  const store = new Map();
  const kv = {
    get: async (k, t) => (store.has(k) ? (t === "json" ? JSON.parse(store.get(k)) : store.get(k)) : null),
    put: async (k, v) => { store.set(k, String(v)); },
    delete: async (k) => { store.delete(k); },
    list: async () => ({ keys: [] }),
  };
  let me = { id: "u1", email: "sam@acmebakery.com", role: "user", created_date: "2026-01-01T00:00:00Z" };
  globalThis.fetch = async (url) => {
    const p = new URL(String(url)).pathname;
    const body = p.endsWith("/entities/User/me") ? me : /\/entities\/User\/[^/]+$/.test(p) ? { id: p.split("/").pop() } : [];
    return new Response(JSON.stringify(body), { status: 200 });
  };
  const FN = R + "functions/api/apps/6a8b5eb7787b8a4d6a18f662/functions/";
  const call = async (name, body) => {
    const mod = await import(FN + name + ".js");
    const request = new Request("https://x/", { method: "POST", headers: { authorization: "Bearer t", "content-type": "application/json" }, body: JSON.stringify(body) });
    const res = await mod.onRequestPost({ request, env: { PUBLISHED_HTML: kv } });
    return { status: res.status, data: await res.json() };
  };

  let r = await call("enterprise", { action: "apply", ...good });
  assert(r.status === 503 && /paused/i.test(r.data.error) && !store.has("enterprise:apps"), "nobody can apply while Enterprise is paused, and nothing is saved");
  r = await call("enterprise", { action: "mine" });
  assert(r.data.paused === true && r.data.application === null, "the Enterprise page is told it's paused");

  // An application from before the pause: admins can still see and reject it, but not approve or turn it on.
  store.set("enterprise:apps", JSON.stringify([{ id: "a1", userId: "u9", accountEmail: "x@example.com", status: "new", orgName: "Old Co", entityType: "llc", seats: 4, workEmail: "x@example.com", website: "" }]));
  me = { id: "admin1", email: "boss@example.com", role: "admin" };
  r = await call("enterprise", { action: "list" });
  assert(r.status === 200 && r.data.applications.length === 1 && r.data.paused === true, "admins still see old applications, marked paused");
  r = await call("enterprise", { action: "set-status", id: "a1", status: "approved" });
  assert(r.status === 409 && /paused/i.test(r.data.error), "an application can't be approved while paused");
  r = await call("enterprise", { action: "activate", id: "a1" });
  assert(r.status === 409 && /paused/i.test(r.data.error) && !store.has("grant:u9"), "Enterprise can't be turned on for anyone while paused");
  r = await call("enterprise", { action: "set-status", id: "a1", status: "rejected" });
  assert(r.status === 200 && r.data.applications[0].status === "rejected", "an old application can still be rejected");

  // Monitor's plan buttons can't give Enterprise either, but other plans still work.
  r = await call("admin-grant", { grants: [{ userId: "u5", plan: "enterprise", planExpiresAt: null, seats: 5 }] });
  assert(r.status === 409 && /paused/i.test(r.data.error) && !store.has("grant:u5"), "Monitor can't give Enterprise while it's paused");
  r = await call("admin-grant", { grants: [{ userId: "u5", plan: "pro", planExpiresAt: null }] });
  assert(r.status === 200 && JSON.parse(store.get("grant:u5")).plan === "pro", "Monitor can still give Pro");

  // The day it's turned back on, applying works again (so the code stays tested).
  P.setEnterpriseForTests(true);
  me = { id: "u1", email: "sam@acmebakery.com", role: "user", created_date: "2026-01-01T00:00:00Z" };
  r = await call("enterprise", { action: "apply", ...good });
  assert(r.status === 200 && r.data.application && r.data.application.status === "new", "with Enterprise back on, applying works again");
  P.setEnterpriseForTests(false);

  // Deleting an account deletes its application, and only its own.
  const before = JSON.parse(store.get("enterprise:apps")).length;
  assert((await E.removeApplicationOf(kv, "u1")) === 1 && JSON.parse(store.get("enterprise:apps")).length === before - 1, "deleting an account deletes its Enterprise application");
  let writes = 0;
  const counted = { ...kv, put: async (k, v) => { writes++; return kv.put(k, v); } };
  assert((await E.removeApplicationOf(counted, "nobody")) === 0 && writes === 0, "an account without an application costs no storage write");
  assert(/removeApplicationOf\(kv, uid\)/.test(read("cloudflare-lib/accountdelete.js")), "account deletion calls it");

  // Every page and button follows the switch.
  const ent = read("src/pages/Enterprise.jsx");
  assert(/const canApply = ENTERPRISE_ON &&/.test(ent) && /Enterprise is paused/.test(ent) && /ENTERPRISE_ON && status &&/.test(ent), "the Enterprise page shows 'paused' and no form");
  assert(/!ENTERPRISE_ON && p\.id === "enterprise"[\s\S]{0,200}Paused for now/.test(read("src/components/landing/PricingCards.jsx")), "the price cards say 'Paused for now' instead of 'Contact sales'");
  assert(/p\.id === "enterprise" && !ENTERPRISE_ON[\s\S]{0,250}Paused for now/.test(read("src/components/PlansDialog.jsx")), "the app's plan dialog says 'Paused for now'");
  const subs = read("src/components/Subscriptions.jsx");
  assert(/ENTERPRISE_ON \? \(\s*<button\s+onClick=\{onEnterprise\}/.test(subs) && /ENTERPRISE_ON && enterpriseOpen &&/.test(subs), "the Shop's Enterprise card can't open the application");
  assert(/ENTERPRISE_ON \? \[\["\/enterprise", "Enterprise"\]\] : \[\]/.test(read("src/components/PublicLayout.jsx")), "the site menu leaves Enterprise out");
  assert(/ENTERPRISE_ON && \{\s*eyebrow: "Enterprise"/.test(read("src/pages/Landing.jsx")) && /\]\.filter\(Boolean\);/.test(read("src/pages/Landing.jsx")), "the home page leaves its Enterprise part out");
  assert(/\{ENTERPRISE_ON && <Link to="\/enterprise"/.test(read("src/pages/Business.jsx")), "the business page has no Enterprise link");
  assert(/disabled=\{!ENTERPRISE_ON\}/.test(read("src/components/monitor/UserActions.jsx")), "Monitor's plan list greys out Enterprise");
  const apps = read("src/components/monitor/EnterpriseApps.jsx");
  assert(/ENTERPRISE_ON && a\.status !== "approved"/.test(apps) && /ENTERPRISE_ON && a\.status === "approved"/.test(apps), "Monitor hides Approve and Activate");
  const legal = read("src/pages/Legal.jsx").replace(/\s+/g, " ");
  assert(/<h2>Enterprise \(paused right now\)<\/h2>/.test(legal) && /Enterprise is paused right now, like payments\. Nobody can apply for it, buy it or be given it/.test(legal), "the Terms say Enterprise is paused");
  assert(/Enterprise is paused right now, so we aren't taking applications and collect nothing for it/.test(legal) && /any Enterprise application you\s+sent/.test(legal), "the Privacy Policy says so too, and that deleting an account deletes the application");
  const help = (await import(R + "cloudflare-lib/helpguide.js"));
  assert(Object.values(help).some((v) => typeof v === "string" && /Enterprise is paused for now/.test(v)), "the AI's help says Enterprise is paused");
  assert(/Enterprise is paused for now/.test(read("functions/api/support-reply.js")), "the support email AI says so too");
  const { PAGES } = await import(R + "cloudflare-lib/pagemeta.js");
  assert(/paused/.test(PAGES.enterprise.description), "the Enterprise link preview says paused");
  // Only this test may flip the switch.
  const { execSync } = await import("node:child_process");
  const users = execSync('git grep -l "setEnterpriseForTests" -- src functions cloudflare-lib', { cwd: new URL("../", import.meta.url) }).toString().trim().split(/\s+/);
  assert(users.length === 1 && users[0] === "cloudflare-lib/payments.js", "nothing in the app turns Enterprise on by itself");
}
