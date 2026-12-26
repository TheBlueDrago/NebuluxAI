// Offline guard: the price and credits people see are what checkout charges and what the
// credit server gives. Plan prices are written in several places (Base44's create-checkout,
// which charges, and every page that shows them); if one changes without the others, people
// would see one price and pay another. Run: node scripts/test-prices.mjs
import { readFileSync } from "node:fs";

const assert = (c, m) => {
  if (!c) {
    console.error("FAIL", m);
    process.exitCode = 1;
  } else console.log("ok", m);
};
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const load = (p) => import(new URL("../" + p, import.meta.url).href);

// What checkout charges (authoritative).
const checkout = read("base44/functions/create-checkout/entry.ts");
const planPrice = (id) => Number((checkout.match(new RegExp(`\\b${id}: \\{\\s*name: "[^"]+",\\s*price: "([\\d.]+)"`)) || [])[1]);
const PRICE = { pro: planPrice("pro"), team: planPrice("team") };
// As prices are written: $15, $10.
const usd = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(2));
assert(PRICE.pro > 0 && PRICE.team > 0, `checkout prices found (Pro $${PRICE.pro}, Team $${PRICE.team})`);

// Every page that shows a plan price.
const { PUBLIC_PLANS } = await load("src/lib/publicPlans.js");
for (const id of ["pro", "team"]) {
  const p = PUBLIC_PLANS.find((x) => x.id === id);
  assert(p && Number(p.price.replace("$", "")) === PRICE[id], `public pricing shows ${id} at checkout's price`);
}
const billing = read("src/pages/Billing.jsx");
for (const id of ["pro", "team"]) {
  const block = billing.slice(billing.indexOf(`    ${id}: {`), billing.indexOf("icon:", billing.indexOf(`    ${id}: {`)));
  const n = PRICE[id];
  assert(block.includes(`amount: ${n},`) && block.includes(`price: "$${usd(n)} / month"`) && block.includes(`Subscribe — $${usd(n)}/mo`), `Billing shows and totals ${id} at $${n}`);
}
const shop = read("src/components/Subscriptions.jsx");
const card = (fn) => shop.slice(shop.indexOf(`function ${fn}`), shop.indexOf("\nfunction ", shop.indexOf(`function ${fn}`) + 1));
assert(card("Plan2Card").includes(`<PriceTag amount={${PRICE.pro}}`), "the Shop's Pro card shows checkout's price");
assert(card("TeamCard").includes(`<PriceTag amount={${PRICE.team}}`), "the Shop's Team card shows checkout's price");
const panel = read("src/components/profile/SubscriptionPanel.jsx");
assert(panel.includes(`pro: { name: "Pro", price: "$${usd(PRICE.pro)} a month" }`) && panel.includes(`team: { name: "Team", price: "$${usd(PRICE.team)} a month" }`), "Settings → Subscriptions shows checkout's prices");
const refresh = read("src/lib/creditRefresh.js");
assert(refresh.includes(`{ id: "pro", name: "Pro", price: ${PRICE.pro} }`) && refresh.includes(`{ id: "team", name: "Team", price: ${PRICE.team} }`), "the out-of-credits Upgrade button uses checkout's prices");

// Credits: what checkout's receipt says, what pages promise, and what the credit server gives.
const { PLAN_TOTALS } = await load("cloudflare-lib/planTotals.js");
for (const id of ["pro", "team"]) {
  const t = PLAN_TOTALS[id];
  const desc = (checkout.match(new RegExp(`${id}: \\{[\\s\\S]*?description: "([^"]+)"`)) || [])[1] || "";
  assert(desc.includes(`${t.ai} Nebulux AI`) && desc.includes(`${t.aiCode} Code`) && desc.includes(`${t.galaxy5} Galaxy`) && desc.includes(`${t.space5} Space`), `checkout's ${id} description matches its monthly credits`);
  // Every AI shares the usage limits now (owner, 2026-11-03); the paid plans' limits are for the owner to
  // set, so their cards say "higher usage limits" instead of per-AI credits.
  const pub = PUBLIC_PLANS.find((x) => x.id === id).features.join(" | ");
  assert(/Higher usage limits than (Free|Pro)( once plans open)?, shared by every AI/.test(pub) && !/Nebulux AI credits|Nebula credits/.test(pub), `public pricing describes ${id}'s usage limits, not per-AI credits`);
}
const pro = card("Plan2Card");
const team = card("TeamCard");
assert(/higherLimits\("Free"\)/.test(pro) && !/Nebulux AI credits/.test(pro), "the Shop's Pro card describes its usage limits");
assert(/higherLimits\("Pro"\)/.test(team) && !/Nebulux AI credits/.test(team), "the Shop's Team card describes its usage limits");
const { POOL_LIMITS } = await load("cloudflare-lib/creditSession.js");
const n = (x) => x.toLocaleString("en-US");
assert(PUBLIC_PLANS.find((x) => x.id === "free").features.some((f) => f.startsWith(`${n(POOL_LIMITS.free.session)} tokens every 5 hours and ${n(POOL_LIMITS.free.week)} a week`)), "public pricing lists Free's usage limits as the server enforces them");

// Credit packs: checkout's price table matches the app's.
const { PACK_PRICES } = await load("cloudflare-lib/creditPacks.js");
const SLUG = { ai: "ai", aiCode: "code", galaxy5: "galaxy", space5: "space" };
const rows = Object.fromEntries([...checkout.matchAll(/^\s+(ai|code|galaxy|space): (\{ \d+: [^}]+\}),?$/gm)].map((m) => [m[1], m[2]]));
assert(Object.entries(PACK_PRICES).every(([tier, sizes]) => rows[SLUG[tier]] === `{ ${Object.entries(sizes).map(([n, p]) => `${n}: "${p}"`).join(", ")} }`), `credit-pack prices match checkout (${JSON.stringify(rows)})`);

// Prices written out in words anywhere in the app, link previews and guides ("Pro is $1 a
// month", "$5 a month for the whole team"): each one next to "Pro" or "Team" must be that
// plan's checkout price.
{
  const { readdirSync, statSync } = await import("node:fs");
  const root = new URL("../", import.meta.url);
  const files = [];
  const walk = (rel) => {
    for (const f of readdirSync(new URL(rel, root))) {
      const p = `${rel}${f}`;
      if (statSync(new URL(p, root)).isDirectory()) walk(`${p}/`);
      else if (/\.(jsx?|mjs)$/.test(f)) files.push(p);
    }
  };
  walk("src/");
  walk("cloudflare-lib/");
  walk("functions/");
  let checked = 0;
  const wrong = [];
  for (const file of files) {
    const text = read(file);
    for (const m of text.matchAll(/\$(\d+(?:\.\d+)?)(?= ?(?:a |per |\/ ?)(?:month|mo)\b)/g)) {
      const around = text.slice(Math.max(0, m.index - 40), m.index + 40);
      const at = Math.min(40, m.index);
      const near = (re) => {
        let best = Infinity;
        for (const k of around.matchAll(re)) best = Math.min(best, Math.abs(k.index - at));
        return best;
      };
      const dPro = near(/\bPro\b/g);
      const dTeam = near(/\b[Tt]eam\b/g);
      if (dPro === Infinity && dTeam === Infinity) continue;
      const plan = dPro < dTeam ? "pro" : "team";
      checked++;
      if (Number(m[1]) !== PRICE[plan]) wrong.push(`${file}: "${around.replace(/\s+/g, " ").trim()}" (${plan} is $${PRICE[plan]})`);
    }
  }
  assert(checked >= 8 && wrong.length === 0, `every written Pro/Team price matches checkout (${checked} checked)${wrong.length ? ": " + wrong.join(" | ") : ""}`);
}

// What checkout really charges today (cloudflare-lib/planPrices.js) is that same price, and no page names a plan we
// don't sell or a monthly price that isn't one of ours (a tester saw "Pro $20" and "Max $100", which are another
// company's plans: owner 2026-12-25).
{
  const { MONTHLY } = await load("cloudflare-lib/planPrices.js");
  assert(MONTHLY.pro === PRICE.pro && MONTHLY.team === PRICE.team && Object.keys(MONTHLY).length === 2, `Stripe checkout charges the prices the pages show (Pro $${MONTHLY.pro}, Team $${MONTHLY.team})`);
  assert(PUBLIC_PLANS.map((p) => p.name).join() === "Free,Pro,Team,Enterprise", "the pricing page and the plans window list the same four plans");
  const { readdirSync, statSync } = await import("node:fs");
  const walk = (rel) => readdirSync(new URL("../" + rel, import.meta.url)).flatMap((f) => (statSync(new URL("../" + rel + f, import.meta.url)).isDirectory() ? walk(rel + f + "/") : /\.(jsx?|html)$/.test(f) ? [rel + f] : []));
  const files = ["src/", "cloudflare-lib/", "functions/"].flatMap(walk).filter((f) => !/siteTemplates|games?\//i.test(f));
  const max = files.filter((f) => /\bMax (plan|\$|for \$)|name: "Max"|"Max plan"|max: "Max/.test(read(f)));
  assert(max.length === 0, "nowhere names a Max plan " + max.join(", "));
  // 10: the old Secret plan; 30, 25: Enterprise seats; 5.99, 14.99: Orbit. (Notes in the code and the guides' made-up examples don't count.)
  const ours = new Set([MONTHLY.pro, MONTHLY.team, 10, 30, 25, 5.99, 14.99]);
  const odd = files.filter((f) => !f.endsWith("guides.js")).flatMap((f) => [...read(f).replace(/^\s*\/\/.*$/gm, "").matchAll(/\$(\d+(?:\.\d+)?) ?(?:\/ ?|a |per )(?:month|mo)\b/g)].filter((m) => !ours.has(Number(m[1]))).map((m) => f + " " + m[0]));
  assert(odd.length === 0, "every monthly price anywhere is one of ours " + odd.join(", "));
}

// Yearly billing: a small discount, the same everywhere it's written.
{
  const { PUBLIC_PLANS: PP, YEARLY_OFF } = await load("src/lib/publicPlans.js");
  const { readFileSync } = await import("node:fs");
  const text = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
  for (const id of ["pro", "team"]) {
    const p = PP.find((x) => x.id === id);
    const want = Math.round(Number(p.price.slice(1)) * 12 * (1 - YEARLY_OFF / 100));
    assert(p.yearly && p.yearly.price === "$" + want, `${id} yearly is ${YEARLY_OFF}% off twelve months ($${want})`);
    assert(text("cloudflare-lib/helpguide.js").includes(`$${want}/year`) && text("functions/api/support-reply.js").includes(`$${want} a year`), `the help AI and support replies say ${id} is $${want} a year`);
  }
  assert(YEARLY_OFF > 0 && YEARLY_OFF <= 20, "the yearly discount is small");
  assert(text("src/pages/Pricing.jsx").includes(`save ${YEARLY_OFF}%`) || text("src/pages/Pricing.jsx").includes(`${YEARLY_OFF}% off`), "the pricing page mentions it");
}
