// Plans as the public pages describe them. Keep in step with the usage limits in
// cloudflare-lib/creditSession.js (POOL_LIMITS, like Claude: every AI shares them), src/lib/publishLimits.js (sites and games)
// and the prices in cloudflare-lib/planPrices.js, which is what checkout charges. Enterprise has no public price: it's
// $30 a seat a month ($25 from 10 seats, $20 from 25) (cloudflare-lib/enterprise.js), quoted after an application.
// Yearly billing: a small discount on paying for 12 months at once (2026-10-17).
// On Free only Nebulux AI can be used; Galaxy, Space and Nebula are Pro and up (cloudflare-lib/planTotals.js mayUseTier).
import { MONTHLY, YEARLY_OFF, yearlyTotal, yearlyPerMonth } from "../../cloudflare-lib/planPrices.js";
import { ENTERPRISE_ON } from "../../cloudflare-lib/payments.js";
import { limitsFor } from "../../cloudflare-lib/creditSession.js";
export { YEARLY_OFF };
const yearly = (monthly) => ({ price: "$" + yearlyTotal(monthly), period: "/year", perMonth: "$" + yearlyPerMonth(monthly) });

// A plan's usage limits as they are right now, so no card can promise more than people get. The paid plans' limits are
// for the owner to set (POOL_LIMITS); until then every plan has Free's, and the cards and the Terms say so.
const n = (x) => x.toLocaleString("en-US");
const amounts = ({ session, week }) => `${n(session)} tokens every 5 hours and ${n(week)} a week`;
export const FREE_USAGE = amounts(limitsFor("free"));
export const sameAsFree = (plan) => amounts(limitsFor(plan)) === FREE_USAGE;
export const ALL_PLANS_SAME = sameAsFree("pro") && sameAsFree("team");
export const usageLine = (plan) =>
  plan === "free" ? FREE_USAGE : `${plan === "team" ? "For each person: " : ""}${amounts(limitsFor(plan))}${sameAsFree(plan) ? " (the same as Free for now)" : ""}`;

export const PUBLIC_PLANS = [
  {
    id: "free",
    name: "Free",
    price: "$0",
    period: "",
    blurb: "Chat with Nebulux AI and publish your first site and game.",
    features: ["Nebulux AI, the everyday AI", usageLine("free"), "3 published websites", "Unlimited games", "ZIP download, two-way GitHub sync and custom domains", "The Nebulux Browser beside your chats", "Free web address"],
  },
  {
    id: "pro",
    name: "Pro",
    price: "$" + MONTHLY.pro,
    period: "/month",
    yearly: yearly(MONTHLY.pro),
    blurb: "All 4 AI models, Nebulux Code and your code to keep.",
    features: [
      "All 4 AIs: Nebulux AI, Galaxy, Space and Nebula",
      usageLine("pro"),
      "10 published websites",
      "Unlimited games",
      "Nebulux Code, where the AI can use your browser for you (Nebulux in Chrome)",
      "Download a ZIP, two-way GitHub sync allowed",
    ],
    highlight: true,
  },
  {
    id: "team",
    name: "Team",
    price: "$" + MONTHLY.team,
    period: "/month",
    yearly: yearly(MONTHLY.team),
    blurb: "Build with up to 2 friends or coworkers.",
    features: [
      "Up to 3 people",
      "All 4 AIs for everyone",
      usageLine("team"),
      "Nebulux Code and Nebulux in Chrome for everyone",
      "10 published websites, unlimited games",
      "Download a ZIP, two-way GitHub sync allowed",
    ],
  },
  {
    id: "enterprise",
    name: "Enterprise",
    price: "Custom",
    period: "",
    // Enterprise is paused (Vidish 2026-12-23, ENTERPRISE_ON in cloudflare-lib/payments.js).
    blurb: ENTERPRISE_ON ? "For registered businesses and organizations of any size." : "Paused for now: we aren't taking applications.",
    features: [
      "As many seats as you need",
      "All 4 AIs for everyone",
      "Usage limits for every seat, shared by every AI",
      "Nebulux Code and Nebulux in Chrome for everyone",
      "Add and remove people yourself",
      "10 published websites, unlimited games",
      "Price based on your number of seats",
    ],
  },
];
