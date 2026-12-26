// Offline test: what the pages and the Help assistant say about the plans matches what the app does.
// - Free has only Nebulux AI; Galaxy, Space and Nebula need Pro or higher (AppShellContext CODE_PLANS, the server's
//   cloudflare-lib/planTotals.js mayUseTier; owner 2026-12-23). No page may say the Free plan has more than Nebulux AI.
// - The AI chooser has no "Buy credits" label (per-AI credits are gone; every AI shares one usage pool).
// - While payments are off, the Help assistant never tells anyone to buy something.
// - The plan cards show the usage limits the server counts with, never more. Payments can't be turned on before Pro's
//   and Team's limits are set above Free's (cloudflare-lib/creditSession.js POOL_LIMITS).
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

{
  // Untrue lines found on 2026-12-25: they stay out of the pages, the guides and the search descriptions.
  const said = files("src").concat("cloudflare-lib/guides.js", "cloudflare-lib/pagemeta.js").filter((f) => !/monitor\//.test(f)).map((f) => [f, read(f).replace(/^\s*(\/\/|\*).*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "")]);
  const never = [
    [/every page has a report button/i, "websites have no Report button (pageserve.js withReportLink); anyone can report a page"],
    [/(every (one|game)|pulse jump)[^.<"]{0,30} was made by describing/i, "our own games weren't made by typing one description"],
    [/3D games made with Nebulux AI/i, "our own 3D games are by the Nebulux team"],
    [/work on your sites and share|one pool of AI credits/i, "a team doesn't share sites or one limit"],
    [/edit code tab|snap a question/i, "the Edit code tab and the Snap a question button are gone"],
    [/like claude\b/i, "other companies' names aren't used to describe our limits"],
    [/lots of our users are young|including kids|safe for kids/i, "Nebulux AI is for 13 and older"],
    [/so visitors can trust it|other sites do one thing/i, "no promises we can't back"],
  ];
  for (const [re, why] of never) {
    const at = said.filter(([, t]) => re.test(t)).map(([f]) => f);
    assert(!at.length, "not on any page: " + why + " " + at.join(", "));
  }
  assert(/<strong>Remixing:<\/strong> anyone signed in can remix a public game\./.test(read("src/pages/Legal.jsx")) && /people can remix their own copy of it/.test(read("src/pages/chat/GamesDesigner.jsx")), "the Terms and the publish box say other people can remix a public game");
}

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

// The plan cards, the shop, the pricing page and the Terms all say what the server gives (2026-12-25: the cards said
// "Higher usage limits" while the Terms said they're the same on every plan). Until the owner sets the paid plans'
// limits, every plan has Free's, so payments must stay off.
const { POOL_LIMITS, limitsFor } = await import(new URL("../cloudflare-lib/creditSession.js", import.meta.url).href);
{
  const L = await import(new URL("../src/lib/publicPlans.js", import.meta.url).href);
  const num = (x) => x.toLocaleString("en-US");
  for (const id of ["free", "pro", "team"]) {
    const l = limitsFor(id), line = L.usageLine(id), same = id !== "free" && l.session === POOL_LIMITS.free.session && l.week === POOL_LIMITS.free.week;
    assert(line.includes(`${num(l.session)} tokens every 5 hours and ${num(l.week)} a week`) && /the same as Free for now/.test(line) === same, `${id}'s card shows its real limits: ${line}`);
    assert(L.PUBLIC_PLANS.find((p) => p.id === id).features.includes(line), `the public card for ${id} uses that line`);
  }
  for (const f of ["src/pages/Billing.jsx", "src/components/Subscriptions.jsx"]) assert(/usageLine\("pro"\)/.test(read(f)) && /usageLine\("team"\)/.test(read(f)), f + " uses it too");
  const legal = read("src/pages/Legal.jsx");
  assert(L.ALL_PLANS_SAME === /Right now the limits are the same on every plan\./.test(legal) && (!L.ALL_PLANS_SAME || legal.includes("100,000 tokens")), "the Terms say the limits are the same on every plan exactly while they are");
  const more = files("src").concat("cloudflare-lib/helpguide.js", "cloudflare-lib/pagemeta.js", "cloudflare-lib/guides.js").filter((f) => /(higher|highest|more|bigger) (usage )?limits/i.test(read(f).replace(/^\s*(\/\/|\*).*$/gm, "").replace(/ALL_PLANS_SAME \? "[^"]*" : "[^"]*"/g, "")));
  assert(!L.ALL_PLANS_SAME || !more.length, "no page promises higher limits while there are none " + more.join(", "));
  // Each person on a team has their own limits (openPool is asked with the person's own ID).
  const shared = files("src").filter((f) => /shares? its usage limits|Shared by everyone on it|Shared usage limit/i.test(read(f)));
  assert(!shared.length && /openPool\(env\.DB, user\.id,/.test(read("functions/api/apps/6a8b5eb7787b8a4d6a18f662/functions/chatCompletion.js")), "no page says a team shares one limit: everyone has their own " + shared.join(", "));
  // Nebulux AI is for 13 and older, so no page offers it to kids (the Terms; childblock.js deletes under-13 accounts).
  const kids = files("src").filter((f) => !/monitor\//.test(f) && /safe for kids|including kids|for kids\b|all ages/i.test(read(f).replace(/^\s*\/\/.*$/gm, "")));
  assert(!kids.length && /Nebulux AI is for people 13 and older\./.test(read("src/pages/Landing.jsx")), "no page says it's for kids; the home page says 13 and older " + kids.join(", "));
}
const above = (a, b) => !!a && !!b && a.session > b.session && a.week > b.week;
const limitsSet = above(POOL_LIMITS.pro, POOL_LIMITS.free) && above(POOL_LIMITS.team, POOL_LIMITS.pro);
assert(!PAYMENTS_ON || limitsSet, "payments stay off until Pro's and Team's usage limits are set above Free's (now: " + Object.keys(POOL_LIMITS).join(", ") + ")");
