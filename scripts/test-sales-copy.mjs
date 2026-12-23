// Offline test: while paid plans and credit packs can't be bought (SALES_OPEN in src/lib/salesOpen.js), the
// public pages say they're coming soon instead of offering them: the Pro and Team cards say Coming soon,
// the pricing page's first line and credits answer say so, and the home page doesn't send people to a
// credit packs section that isn't there. Run: node scripts/test-sales-copy.mjs
import { readFileSync } from "node:fs";
const assert = (c, m) => {
  if (!c) {
    console.error("FAIL", m);
    process.exitCode = 1;
  } else console.log("ok", m);
};
const read = (p) => readFileSync(new URL("../src/" + p, import.meta.url), "utf8");
const open = /export const SALES_OPEN = true/.test(read("lib/salesOpen.js"));
const cards = read("components/landing/PricingCards.jsx"), pricing = read("pages/Pricing.jsx"), landing = read("pages/Landing.jsx");
assert(/import \{ PLANS_OPEN(, ENTERPRISE_ON)? \} from "@\/lib\/salesOpen"/.test(cards) && /!PLANS_OPEN && \(p\.id === "pro" \|\| p\.id === "team"\)[\s\S]{0,300}Coming soon/.test(cards), "the Pro and Team cards say Coming soon while sales are closed");
assert(/PLANS_OPEN\s*\?\s*"Start free\. Pro is[^"]*"\s*:\s*"Start free\. Paid plans are coming soon/.test(pricing), "the pricing page's first line says paid plans are coming soon while sales are closed");
assert(/PLANS_OPEN \? ", and paid plans get higher limits\." : "\. Paid plans with higher limits are coming soon\."/.test(pricing), "the usage limits answer says paid plans are coming soon while sales are closed");
assert(/USAGE_CREDITS_ON_SALE \? "Hit your 5-hour limit\?[^"]*" : "Usage credits[^"]*coming soon too\."/.test(landing), "the home page says usage credits are coming soon too while sales are closed");
// No credit packs or referrals any more (owner, 2026-11-03): usage credits instead.
const all2 = cards + pricing + landing + read("pages/Billing.jsx") + read("components/Subscriptions.jsx");
assert(!/credit packs?|one-time packs?|refer (a )?friend/i.test(all2), "no page offers credit packs or referrals");
// Links to a section of another page only where that section exists.
const all = cards + pricing + landing;
assert(!/to="\/pricing#/.test(all) || /id="packs"/.test(pricing), "no link to a pricing page section that isn't there");
console.log(open ? "(sales are open now)" : "(sales are closed now)");
// What search engines and link previews show for /pricing says the same.
const { PAGES } = await import("../cloudflare-lib/pagemeta.js");
assert(/Pro (is|at) \$15 a month/.test(PAGES.pricing.description) && !/packs start at/.test(PAGES.pricing.description), "the pricing page's search description follows SALES_OPEN too");

// The Upgrade popup is the main way to buy: it has real buttons and says the plans are here.
{
  const d = read("components/PlansDialog.jsx");
  assert(/The plans are here!/.test(d) && !/aren't open yet/.test(d) && /startCheckout\(id, yearly\)/.test(d), "the Upgrade popup sells Pro and Team once payments are on");
  assert(/disabled=\{!PLANS_OPEN \|\| !!buying\}/.test(d) && /Payments are turned off until they're set up/.test(d), "while payments are off, the Upgrade popup's Choose buttons say Coming soon and can't be pressed");
  assert(!/Paid plans[^"]*coming soon/.test(landing.split("\n").filter((l) => !l.includes("SALES_OPEN")).join("\n")), "the home page doesn't say paid plans are coming soon");
}

// While payments are off (PLANS_OPEN), no page says the paid plans can be bought (2026-12-22).
// payments off (2026-12-22)
{
  const about = read("pages/About.jsx"), subs = read("components/Subscriptions.jsx"), billing = read("pages/Billing.jsx"), news = read("pages/WhatsNew.jsx");
  assert(/PLANS_OPEN \? " The paid plans are here too:[^"]*" : " Enjoy a free week of Pro membership until we get our plans set up:[^"]*Payments are turned off for now, so Pro and Team can't be bought yet/.test(landing), "home page FAQ: 'Is Nebulux AI free?' says plans can't be bought while payments are off");
  assert(/PLANS_OPEN \? " And the paid plans are here\." : " Pro and Team can't be bought yet\."/.test(landing) && !/credits for all 4 AIs every month/.test(landing), "home page: 'Free to start' follows the payments switch and gives the real Free limits");
  assert(/PLANS_OPEN \? "\$20 a month for the whole team" : "Coming soon: \$20 a month for the whole team"/.test(landing), "home page: the Team section says coming soon while payments are off");
  const loose = landing.split("\n").filter((l) => !/PLANS_OPEN|SALES_OPEN|USAGE_CREDITS_ON_SALE/.test(l)).join("\n");
  assert(!/paid plans are here|Pro is \$15 a month/i.test(loose), "home page: nothing else says the paid plans are here");
  assert(/PLANS_OPEN \? "Free to start, \$15 a month for Pro\." : "Free to start, and paid plans can't be bought yet\."/.test(about), "About: follows the payments switch");
  assert(/PLANS_OPEN \? "The plans are here! Pick the one that fits you\." : "Payments are turned off for now/.test(subs), "Plans page: its first line follows the payments switch");
  assert(/\{PLANS_OPEN && \(\s*<span[^>]*>\s*<Lock[^>]*\/> Secure checkout/.test(subs) && /\{PLANS_OPEN && <span>Pay monthly or yearly<\/span>\}/.test(subs), "Plans page: 'Secure checkout' and 'Pay monthly or yearly' only show once payments are on");
  assert(/For now, everyone gets the Free plan\{TRIAL_ON \? ", and every new account gets a free week of Pro" : ""\}\./.test(subs), "Plans page: the coming-soon note mentions the free week of Pro for new accounts");
  assert(/disabled=\{loading \|\| !agreed \|\| !PLANS_OPEN\}/.test(billing) && /!PLANS_OPEN \? "Coming soon"/.test(billing) && /\{!PLANS_OPEN && <p[^>]*>\{PAYMENTS_OFF\}<\/p>\}/.test(billing), "checkout: Subscribe can't be pressed while payments are off, and says why");
  const dec = news.slice(news.indexOf('date: "December 2026"'), news.indexOf('date: "November 2026"'));
  assert(/Payments are turned off for now/.test(dec) && /Enjoy a free week of Pro membership until we get our plans set up/.test(dec), "What's new: says payments are off and about the free week");
}

// buy buttons on sites are off (2026-12-22): while site-checkout.js answers every buy button with SHOP_SOON,
// the pages say selling is coming soon, nobody is offered early access, and ZIP/GitHub aren't called Pro-only.
{
  const fn = readFileSync(new URL("../functions/api/apps/6a8b5eb7787b8a4d6a18f662/functions/site-checkout.js", import.meta.url), "utf8");
  const off = /return json\(\{ error: SHOP_SOON, soon: true \}, 503\);\s*\}\s*$/.test(fn);
  const pages = ["pages/Landing.jsx", "pages/Business.jsx", "pages/Pricing.jsx", "pages/Safety.jsx"].map((p) => [p, read(p)]);
  if (off) {
    for (const [p, s] of pages) assert(/Selling is coming soon: buy buttons are switched off for now, so nothing can be sold or charged yet\./.test(s) || /Buy buttons on sites people make are switched off for now/.test(s), p + ": says buy buttons on sites are switched off");
    for (const [p, s] of pages) assert(!/early access|being upgraded right now/i.test(s), p + ": doesn't offer early access to selling");
    const safety = read("pages/Safety.jsx");
    assert(!/"Buy buttons on (a site|sites people make) always/.test(safety), "Safety: doesn't say buy buttons open a checkout while they're off");
  }
  const exp = readFileSync(new URL("../src/lib/exportAccess.js", import.meta.url), "utf8");
  if (/return \{ allowed: true, why: "" \};/.test(exp)) {
    for (const [p, s] of pages) assert(!/on Pro you can download|On Pro and Team, download/.test(s), p + ": doesn't call ZIP and GitHub Pro-only (every plan has them)");
  }
  assert(/PLANS_OPEN \? "" : " It's coming soon and can't be bought yet\."/.test(read("pages/Business.jsx")), "Business: the Team plan says coming soon while payments are off");
}
