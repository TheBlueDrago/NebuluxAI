import React, { Suspense, lazy, useState } from "react";
import PaymentsNotice from "@/components/PaymentsNotice";
import { SALES_OPEN, PLANS_OPEN, COMING_SOON, ENTERPRISE_ON } from "@/lib/salesOpen";
import { YEARLY_OFF, yearlyTotal, yearlyPerMonth } from "../../cloudflare-lib/planPrices.js";
import { startCheckout } from "@/lib/startCheckout";
import { paymentError } from "@/lib/paymentError";
import { motion } from "framer-motion";
import { Check, ArrowRight, Loader2, Lock, X } from "lucide-react";

// The Enterprise application, opened right here (not the public page with its own menu).
const EnterpriseApply = lazy(() => import("@/pages/Enterprise"));
import { useNavigate, Link } from "react-router-dom";
import { savedDiscount, promoPctFor } from "@/lib/promoDiscount";
import { discountedPrice } from "../../cloudflare-lib/discounts.js";
import { TRIAL_ON } from "../../cloudflare-lib/offers.js";
import { openBuyUsage, USAGE_CREDITS_ON_SALE } from "@/lib/usageCredits";

function FreeCard({ onFree, current }) {
  const features = ["100,000 tokens every 5 hours", "1,000,000 tokens a week, shared by every AI", "3 websites and unlimited games", "ZIP, two-way GitHub sync and custom domains"];
  return (
    <div className="bg-slate-900/80 backdrop-blur-xl border-2 border-indigo-500/60 rounded-3xl p-6 shadow-2xl shadow-indigo-500/10 flex flex-col">
      <div className="flex items-center justify-between">
        <h3 className="text-xl font-bold text-white">Free</h3>
        <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/40">
          {current ? "Current" : "$0"}
        </span>
      </div>
      <div className="h-px bg-slate-700/60 my-4" />
      <ul className="space-y-3 flex-1">
        {features.map((f) => (
          <li key={f} className="flex items-start gap-2 text-slate-200 text-sm">
            <Check className="w-4 h-4 text-indigo-400 mt-0.5 shrink-0" />
            <span>{f}</span>
          </li>
        ))}
      </ul>
      <div className="mt-4 pt-4 border-t border-slate-700/40">
        <p className="text-xs text-slate-400 leading-relaxed">
          Your messages and the AI's answers count toward the limit. Longer builds, higher effort and the stronger AIs use more of it.
        </p>
      </div>
      <button
        onClick={onFree}
        className="mt-4 w-full inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-indigo-600 text-[#fff] font-medium hover:bg-indigo-700 transition-colors"
      >
        Continue
        <ArrowRight className="w-4 h-4" />
      </button>
    </div>
  );
}

// A price chip, with the new-member discount or a promo code when one applies (the old price crossed out).
// $15, $10.50: cents only when there are some.
const usd = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(2));
// What a plan costs with the Monthly / Yearly switch and any promo code. The main number is always
// per month; yearly says underneath what's charged today.
function planPrice(amount, yearly, pct) {
  if (!yearly) return { top: discountedPrice(amount, pct), old: pct ? amount : null, sub: "Billed monthly" };
  const paid = discountedPrice(yearlyTotal(amount), pct);
  return { top: Math.round(paid / 12), old: pct ? yearlyPerMonth(amount) : null, sub: `$${usd(paid)} billed yearly` };
}
function PriceTag({ amount, yearly, pct }) {
  const p = planPrice(amount, yearly, pct);
  return (
    <>
      {p.old ? <s className="opacity-60 mr-1">${usd(p.old)}</s> : null}${usd(p.top)} per month
    </>
  );
}
const Sub = ({ amount, yearly, pct }) => <p className="mt-1 text-right text-xs text-slate-400">{planPrice(amount, yearly, pct).sub}</p>;
const Go = ({ busy }) => (busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <>Continue <ArrowRight className="w-4 h-4" /></>);

function Plan2Card({ onPro, yearly, busy, pct }) {
  const features = ["All 4 AIs: Nebulux AI, Galaxy, Space and Nebula", "Higher usage limits than Free, shared by every AI", "Two-way GitHub sync allowed", "Download a ZIP of your website or game in the designers"];
  return (
    <div className="bg-slate-900/80 backdrop-blur-xl border-2 border-emerald-500/60 rounded-3xl p-6 shadow-2xl shadow-emerald-500/10 flex flex-col">
      <div className="flex items-center justify-between">
        <h3 className="text-xl font-bold text-white">Pro</h3>
        <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
          <PriceTag amount={15} yearly={yearly} pct={pct} />
        </span>
      </div>
      <Sub amount={15} yearly={yearly} pct={pct} />
      <div className="h-px bg-slate-700/60 my-4" />
      <ul className="space-y-3 flex-1">
        {features.map((f) => (
          <li key={f} className="flex items-start gap-2 text-slate-200 text-sm">
            <Check className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
            <span>{f}</span>
          </li>
        ))}
      </ul>
      <div className="mt-4 pt-4 border-t border-slate-700/40">
        <p className="text-xs text-slate-400 leading-relaxed">
          Your messages and the AI's answers count toward the limit. Longer builds, higher effort and the stronger AIs use more of it.
        </p>
      </div>
      <button
        onClick={onPro}
        disabled={busy}
        className="mt-4 w-full inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-br from-emerald-700 to-teal-700 text-[#fff] font-medium hover:opacity-90 transition-opacity"
      >
        <Go busy={busy} />
      </button>
    </div>
  );
}

function TeamCard({ onTeam, yearly, busy, pct }) {
  const features = [
    "All 4 AIs: Nebulux AI, Galaxy, Space and Nebula",
    "Higher usage limits than Pro, shared by every AI",
    "Add up to 2 people (3 with you)",
    "Two-way GitHub sync allowed",
    "Download a ZIP of your website or game in the designers",
  ];
  return (
    <div className="bg-slate-900/80 backdrop-blur-xl border-2 border-sky-500/60 rounded-3xl p-6 shadow-2xl shadow-sky-500/10 flex flex-col">
      <div className="flex items-center justify-between">
        <h3 className="text-xl font-bold text-white">Team</h3>
        <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-sky-500/20 text-sky-300 border border-sky-500/40">
          <PriceTag amount={20} yearly={yearly} pct={pct} />
        </span>
      </div>
      <Sub amount={20} yearly={yearly} pct={pct} />
      <div className="h-px bg-slate-700/60 my-4" />
      <ul className="space-y-3 flex-1">
        {features.map((f) => (
          <li key={f} className="flex items-start gap-2 text-slate-200 text-sm">
            <Check className="w-4 h-4 text-sky-400 mt-0.5 shrink-0" />
            <span>{f}</span>
          </li>
        ))}
      </ul>
      <div className="mt-4 pt-4 border-t border-slate-700/40">
        <p className="text-xs text-slate-400 leading-relaxed">
          Everyone on the team shares its usage limits, so what one person uses counts for all of you.
        </p>
      </div>
      <button
        onClick={onTeam}
        disabled={busy}
        className="mt-4 w-full inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-br from-sky-700 to-indigo-600 text-[#fff] font-medium hover:opacity-90 transition-opacity"
      >
        <Go busy={busy} />
      </button>
    </div>
  );
}

function EnterpriseCard({ onEnterprise }) {
  const features = [
    "For registered organizations (LLC, corporation, nonprofit…)",
    "As many seats as you need",
    "Usage limits for every seat, shared by every AI",
    "All 4 AIs, ZIP download and two-way GitHub sync",
    "10 published websites and unlimited games",
  ];
  return (
    <div className="bg-slate-900/80 backdrop-blur-xl border-2 border-violet-500/60 rounded-3xl p-6 shadow-2xl shadow-violet-500/10 flex flex-col">
      <div className="flex items-center justify-between">
        <h3 className="text-xl font-bold text-white">Enterprise</h3>
        <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-violet-500/20 text-violet-300 border border-violet-500/40">Custom</span>
      </div>
      <div className="h-px bg-slate-700/60 my-4" />
      <ul className="space-y-3 flex-1">
        {features.map((f) => (
          <li key={f} className="flex items-start gap-2 text-slate-200 text-sm">
            <Check className="w-4 h-4 text-violet-400 mt-0.5 shrink-0" />
            <span>{f}</span>
          </li>
        ))}
      </ul>
      <div className="mt-4 pt-4 border-t border-slate-700/40">
        <p className="text-xs text-slate-400 leading-relaxed">
          {ENTERPRISE_ON ? "The price depends on how many people use it. Tell us about your organization and we'll send a quote." : "Enterprise is paused for now, so we aren't taking applications."}
        </p>
      </div>
      {ENTERPRISE_ON ? (
        <button
          onClick={onEnterprise}
          className="mt-4 w-full inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-br from-violet-600 to-indigo-600 text-white font-medium hover:opacity-90 transition-opacity"
        >
          Contact sales
          <ArrowRight className="w-4 h-4" />
        </button>
      ) : (
        <span aria-disabled="true" className="mt-4 w-full inline-flex items-center justify-center px-6 py-2.5 rounded-xl bg-slate-800/60 text-slate-400 font-medium cursor-default">Paused for now</span>
      )}
    </div>
  );
}

// A heading for each part of the shop.
function SectionTitle({ title, sub }) {
  return (
    <div className="text-center">
      <h2 className="text-2xl sm:text-3xl font-bold text-white">{title}</h2>
      {sub && <p className="text-slate-400 mt-2 text-sm">{sub}</p>}
    </div>
  );
}

// The Shop: the plans, then usage credits (money that extends the 5-hour limit, like Claude's extra usage).
// offer: the signed-in user's new-member offer (from the credit status), if any.
// Greyed out and unclickable while plans are "coming soon" (lib/salesOpen.js).
function Soon({ children, open = SALES_OPEN, label = "Coming soon" }) {
  if (open) return children;
  return (
    <div className="relative">
      <div aria-hidden="true" className="opacity-40 grayscale pointer-events-none select-none h-full">
        {children}
      </div>
      <span className="absolute top-3 left-1/2 -translate-x-1/2 rounded-full bg-slate-900/90 border border-indigo-400/40 px-3 py-1 text-xs font-semibold text-indigo-200 whitespace-nowrap">{label}</span>
    </div>
  );
}

// plan: the plan the signed-in person has now (undefined when signed out or not known yet).
export default function Subscriptions({ onFree, offer, plan }) {
  const soon = (id) => (plan === id ? "Your plan now" : undefined);
  const pct = offer?.discountAvailable ? offer.discountPct : 0;
  const navigate = useNavigate();
  const [enterpriseOpen, setEnterpriseOpen] = useState(false);
  // A discount code entered on Billing: prices below show it too.
  const [discount] = useState(savedDiscount);
  // The new-member discount is for monthly plans only, never yearly (offers.js DISCOUNT_BILLING).
  const planPct = (id) => Math.max(yearly ? 0 : pct, promoPctFor(discount, id));
  // Monthly or yearly, chosen at the top (the pricing page's switch carries over).
  const [yearly, setYearly] = useState(() => new URLSearchParams(window.location.search).get("billing") === "yearly");
  const [buying, setBuying] = useState("");
  const [buyError, setBuyError] = useState("");
  const buy = async (plan) => {
    setBuyError("");
    setBuying(plan);
    try {
      await startCheckout(plan, yearly, promoPctFor(discount, plan) ? discount.code : undefined);
    } catch (e) {
      if (e?.response?.status === 401) return navigate("/register?returnTo=" + encodeURIComponent("/chat/shop" + (yearly ? "?billing=yearly" : "")));
      setBuyError(paymentError(e));
      setBuying("");
    }
  };

  return (
    <motion.div
      key="shop"
      className="relative z-10 min-h-screen flex flex-col items-center justify-center px-4 py-10"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1, transition: { duration: 0.6, ease: "easeInOut" } }}
    >
      <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-center">
        <span className="bh-wordmark bg-gradient-to-r from-white via-indigo-200 to-fuchsia-200 bg-clip-text text-transparent">Plans</span>
      </h1>
      <p className="text-slate-400 mt-3 text-center">{PLANS_OPEN ? "The plans are here! Pick the one that fits you." : "Payments are turned off for now, so Pro and Team can't be bought yet and nothing can be charged."}</p>
      <PaymentsNotice className="mt-4" />
      <p className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-slate-400">
        {PLANS_OPEN && (
          <span className="inline-flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-emerald-400" /> Secure checkout, we never see your card
          </span>
        )}
        {PLANS_OPEN && <span>Pay monthly or yearly</span>}
        <span>Prices in US dollars</span>
        <Link to="/safety" className="inline-block py-2 underline hover:text-slate-200">Trust &amp; safety</Link>
      </p>

      <div className="mt-10">
        <SectionTitle title="Plans" sub="Higher usage limits for every AI, plus more features" />
      </div>
      {PLANS_OPEN && (
        <div className="mt-5 inline-flex rounded-full bg-slate-900/70 border border-slate-700/60 p-1" role="group" aria-label="Billing">
          {[[false, "Monthly"], [true, `Yearly · ${YEARLY_OFF}% off`]].map(([v, label]) => (
            <button key={label} type="button" onClick={() => setYearly(v)} aria-pressed={yearly === v} className={`tap-area px-4 py-2 rounded-full text-sm font-semibold transition-colors ${yearly === v ? "bg-white text-slate-900" : "text-slate-300 hover:text-white"}`}>
              {label}
            </button>
          ))}
        </div>
      )}
      {!PLANS_OPEN && (
        <p className="mt-4 px-4 py-2 rounded-full bg-indigo-500/15 border border-indigo-400/40 text-indigo-100 text-sm text-center">{COMING_SOON} For now, everyone gets the Free plan{TRIAL_ON ? ", and every new account gets a free week of Pro" : ""}.</p>
      )}
      {pct > 0 && (
        <p className="mt-4 px-4 py-2 rounded-full bg-amber-500/15 border border-amber-400/40 text-amber-100 text-sm text-center">
          New-member offer: {pct}% off a monthly plan. Not for yearly plans or usage credits.
        </p>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6 mt-8 max-w-7xl w-full">
        <FreeCard onFree={onFree} current={plan === "free"} />
        <Soon open={PLANS_OPEN} label={soon("pro")}>
          <Plan2Card onPro={() => buy("pro")} yearly={yearly} busy={buying === "pro"} pct={planPct("pro")} />
        </Soon>
        <Soon open={PLANS_OPEN} label={soon("team")}>
          <TeamCard onTeam={() => buy("team")} yearly={yearly} busy={buying === "team"} pct={planPct("team")} />
        </Soon>
        <Soon label={soon("enterprise") || (ENTERPRISE_ON ? undefined : "Paused")}>
          <EnterpriseCard onEnterprise={() => setEnterpriseOpen(true)} />
        </Soon>
        {ENTERPRISE_ON && enterpriseOpen && (
          <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center overflow-y-auto bg-black/70 p-4" onMouseDown={(e) => e.target === e.currentTarget && setEnterpriseOpen(false)}>
            <div role="dialog" aria-modal="true" aria-label="Apply for Enterprise" className="relative w-full max-w-xl my-8">
              <button onClick={() => setEnterpriseOpen(false)} aria-label="Close" className="absolute top-3 right-3 z-10 p-1.5 rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white">
                <X className="w-5 h-5" />
              </button>
              <Suspense fallback={<div className="flex justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-slate-400" /></div>}>
                <EnterpriseApply embedded />
              </Suspense>
            </div>
          </div>
        )}
      </div>

      {buyError && <p className="mt-4 text-sm text-red-400 text-center">{buyError}</p>}
      {PLANS_OPEN && (
        <p className="mt-5 max-w-xl text-center text-xs leading-relaxed text-slate-400">
          By choosing a plan you agree to the <Link to="/terms" className="underline hover:text-slate-200">Terms</Link>. Plans renew until you cancel, which you can do any time in Settings. If you're under 18, a parent or guardian needs to say yes first.
        </p>
      )}

      <div className="mt-10 w-full max-w-3xl">
        <SectionTitle title="Usage credits" sub="Keep going when you hit your 5-hour limit" />
        <div className="mt-4 rounded-3xl bg-slate-900/80 border border-slate-700/60 p-6 flex flex-col sm:flex-row sm:items-center gap-4">
          <p className="flex-1 text-sm text-slate-300">Add money, from $5 to $500 ($100 is recommended). When your 5-hour limit runs out, usage credits keep every AI going until it resets. They don't extend the weekly limit, and what they pay for still counts toward it. You can set how much they spend a day in Settings, Usage.</p>
          <button onClick={openBuyUsage} disabled={!USAGE_CREDITS_ON_SALE} title={USAGE_CREDITS_ON_SALE ? undefined : "Payments are turned off until they're set up."} className="shrink-0 px-5 py-2.5 rounded-xl bg-white text-slate-900 font-semibold hover:bg-slate-200 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-white">{USAGE_CREDITS_ON_SALE ? "Buy usage credits" : "Coming soon"}</button>
        </div>
      </div>

      <div className="mt-10 w-full max-w-md mx-auto">
        <button
          onClick={onFree}
          className="w-full inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-br from-indigo-600 to-fuchsia-600 text-white font-medium hover:opacity-90 transition-opacity"
        >
          Continue
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>


    </motion.div>
  );
}