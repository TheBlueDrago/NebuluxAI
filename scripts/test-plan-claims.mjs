// Offline test: what the pages and the Help assistant say about the plans matches what the app does.
// - Free has only Nebulux AI; Galaxy, Space and Nebula need Pro or higher (AppShellContext CODE_PLANS, the server's
//   cloudflare-lib/planTotals.js mayUseTier; owner 2026-12-23). No page may say the Free plan has more than Nebulux AI.
// - The AI chooser has no "Buy credits" label (per-AI credits are gone; every AI shares one usage pool).
// - While payments are off, the Help assistant never tells anyone to buy something.
// - The plan cards promise higher usage limits than Free, so payments can't be turned on before Pro's and Team's
//   limits are set above Free's (cloudflare-lib/creditSession.js POOL_LIMITS).
// Run: node scripts/test-plan-claims.mjs
import { readFileSync } from "node:fs";
const assert = (c, m) => {
  if (!c) {
    console.error("FAIL", m);
    process.exitCode = 1;
  } else console.log("ok", m);
};
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const { readdirSync, statSync } = await import("node:fs");
const files = (dir) =>
  readdirSync(new URL("../" + dir, import.meta.url)).flatMap((n) => {
    const p = dir + "/" + n;
    return statSync(new URL("../" + p, import.meta.url)).isDirectory() ? files(p) : /\.(jsx?|html)$/.test(n) ? [p] : [];
  });

// Galaxy, Space and Nebula are Pro and up, Free isn't.
const shell = read("src/components/AppShellContext.jsx");
const codePlans = JSON.parse((/const CODE_PLANS = (\[[^\]]*\]);/.exec(shell) || [, "[]"])[1].replace(/'/g, '"'));
assert(codePlans.includes("pro") && !codePlans.includes("free"), "Galaxy (the coding AI) is Pro and up in the app (" + codePlans.join(", ") + ")");
const chooser = read("src/components/AiChooser.jsx");
assert(/const freeOnly = shell\?\.codeAllowed === false;/.test(chooser) && /const needsPro = o\.id !== "ai" && freeOnly;/.test(chooser), "the chooser locks Galaxy, Space and Nebula below Pro");
const P = await import(new URL("../cloudflare-lib/planTotals.js", import.meta.url).href);
assert(JSON.stringify(P.STRONG_AI_PLANS) === JSON.stringify(codePlans), "the server's plans for Galaxy, Space and Nebula are the app's (" + P.STRONG_AI_PLANS.join(", ") + ")");
assert(P.mayUseTier("free", "ai") && !["aiCode", "galaxy5", "space5"].some((t) => P.mayUseTier("free", t)) && ["aiCode", "galaxy5", "space5"].every((t) => P.mayUseTier("pro", t)), "Free: only Nebulux AI; Pro: all 4");

// No page says Free has all 4 AIs.
const all4 = /(free[^.<"`]{0,40}(all (4|four)|3|three) AI|all (4|four) AIs?[^.<"`]{0,40}free)/i;
const said = files("src").concat(files("public")).filter((f) => all4.test(read(f)));
assert(said.length === 0, "no page says the Free plan has all 4 AIs " + said.join(", "));
const landing = read("src/pages/Landing.jsx");
assert(/Free: Nebulux AI, 3 websites, unlimited games · No credit card needed/.test(landing), "home page: 'Free: Nebulux AI' under the main button");
assert(/for Nebulux AI, 3 websites and unlimited games/.test(landing) && !/for Nebulux AI, Space and Nebula/.test(landing), "home page: Free's usage is for Nebulux AI only");
assert(/plus Galaxy for programming and Space and Nebula for detailed work on Pro and up\./.test(landing), "home page: Galaxy, Space and Nebula are said to need Pro");
assert(/It's free: Nebulux AI, 3 websites and unlimited games\./.test(read("src/pages/Guide.jsx")), "Guides: 'It's free: Nebulux AI'");
assert(/"Free: Nebulux AI, 3 websites and unlimited games · No credit card needed"/.test(read("src/pages/Register.jsx")), "sign-up page: 'Free: Nebulux AI' (when there's no free week)");
const pricing = read("src/pages/Pricing.jsx");
assert(/They come with Pro, Team and Enterprise, and with the free week of Pro\. On the Free plan you can use Nebulux AI\./.test(pricing) && !/on every plan, Free included\. Galaxy/.test(pricing), "Pricing FAQ: Galaxy, Space and Nebula on Pro and up, Free has Nebulux AI");
assert(/On the Free plan you can use Nebulux AI\. The stronger AIs, Galaxy, Space and Nebula, come with Pro and above/.test(read("src/pages/Legal.jsx")), "Terms: Free has Nebulux AI, the stronger AIs come with Pro");

// The chooser: no buying, and an AI is only off when the shared limit is used up.
assert(!/Buy credits|buy its credits/i.test(chooser), "the AI chooser never says to buy credits");
assert(/if \(typeof left === "number"\) return left > 0;/.test(chooser), "the chooser treats the shared pool (Infinity) as available, so Space and Nebula aren't shown as needing credits");
assert(/Limit reached/.test(chooser), "an AI that can't answer now says 'Limit reached'");

// The Help assistant, with payments off (as now) and on.
const { PAYMENTS_ON, setPaymentsForTests } = await import(new URL("../cloudflare-lib/payments.js", import.meta.url).href);
const helpSrc = read("cloudflare-lib/helpguide.js");
const { HELP_RULES } = await import(new URL("../cloudflare-lib/helpguide.js", import.meta.url).href);
if (!PAYMENTS_ON) {
  assert(!/in the Shop|add money in Billing|bought in the Shop|With the weekly limit used up: upgrade/.test(HELP_RULES), "Help assistant (payments off): never says to buy, upgrade or add money");
  assert(/Payments are turned off for now: Pro \(\$15\/month\) and Team \(\$20\/month, up to 3 people\), usage credits and API funds can't be bought yet, and nothing is charged\./.test(HELP_RULES), "Help assistant (payments off): says nothing can be bought or charged");
  assert(/Promo codes only give a percentage off at checkout, so they can't be used until payments are turned on\./.test(HELP_RULES), "Help assistant (payments off): promo codes wait for payments");
}
assert(/Galaxy \(coding\), Space and Nebula \(the strongest\), which need Pro or higher/.test(HELP_RULES) && /- Free plan: those usage limits, Nebulux AI only \(not Galaxy, Space or Nebula\)/.test(HELP_RULES), "Help assistant: Free has only Nebulux AI");
assert(/\$\{PAYMENTS_ON\s*\?/.test(helpSrc) && (helpSrc.match(/PAYMENTS_ON\s*\?/g) || []).length >= 3, "Help assistant: its buying lines follow the payments switch");
const { TRIAL_ON } = await import(new URL("../cloudflare-lib/offers.js", import.meta.url).href);
assert(!TRIAL_ON || /New accounts get a free week of Pro, with no credit card, then go back to Free\. One per person\./.test(HELP_RULES), "Help assistant: knows about the free week of Pro");
void setPaymentsForTests;

// The plan cards promise higher limits than Free (Pro) and than Pro (Team). Until the owner sets those limits,
// every plan gets Free's, so payments must stay off.
const { POOL_LIMITS } = await import(new URL("../cloudflare-lib/creditSession.js", import.meta.url).href);
const plans = read("src/lib/publicPlans.js");
const promisesMore = /Higher usage limits than Free/.test(plans) && /Higher usage limits than Pro/.test(plans);
const above = (a, b) => !!a && !!b && a.session > b.session && a.week > b.week;
const limitsSet = above(POOL_LIMITS.pro, POOL_LIMITS.free) && above(POOL_LIMITS.team, POOL_LIMITS.pro);
assert(!PAYMENTS_ON || !promisesMore || limitsSet, "payments stay off until Pro's and Team's usage limits are set above Free's, as the plan cards promise (now: " + Object.keys(POOL_LIMITS).join(", ") + ")");
