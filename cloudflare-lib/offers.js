// The new-account offer (owner 2026-12-21): every new account gets a free week of Pro, with no card. When
// the week ends it's back on Free unless they buy a plan. One trial per person: an email address gets it
// once (credits.js claimTrial keeps a list of used addresses; a second account with the same address gets
// noTrial). The credit system gives the free week (credits.js basePlanOf).
//
// Waiting for payments: 20% off a MONTHLY plan for 2 days after the trial ends (not yearly plans, not
// usage credits). It stays off (DISCOUNT_ON) until payments are set up; don't promise it anywhere until then.
export const TRIAL_ON = true;
// Accounts made from this time on get the free week (accounts from before don't).
export const OFFER_START = "2026-12-21T00:00:00Z";
export const TRIAL_DAYS = 7;
export const DISCOUNT_ON = false;
export const DISCOUNT_HOURS = 48;
export const DISCOUNT_PCT = 20;
// Monthly plans only: never yearly plans, never usage credits.
export const DISCOUNT_BILLING = "monthly";
export const PACK_DISCOUNT_PCT = 0;
// Checkout adds this to the name of a purchase made with the discount, so it's only used once.
export const OFFER_TAG = "new member 20% off";
// The words new people see about their free week (owner 2026-12-21).
export const TRIAL_WORDS = "Enjoy a free week of Pro membership until we get our plans set up.";
// Kept for older callers: true while any part of the offer is on.
export const OFFERS_ON = TRIAL_ON || DISCOUNT_ON;

// Base44 dates can lack a time zone ("2026-09-24T10:00:00.123000"); they're UTC.
const utc = (d) => Date.parse(/Z|[+-]\d\d:?\d\d$/.test(String(d || "")) ? d : `${d}Z`);

// -> null for accounts from before the offer (or that already had a trial), else its dates and what's on now.
export function offerFor(user, now = Date.now()) {
  if (!OFFERS_ON || !user) return null;
  const created = utc(user.created_date);
  if (!Number.isFinite(created) || created < Date.parse(OFFER_START)) return null;
  const trialEnds = created + TRIAL_DAYS * 86400000;
  const discountEnds = trialEnds + DISCOUNT_HOURS * 3600000;
  const trial = TRIAL_ON && !user.noTrial;
  return {
    trialEndsAt: new Date(trialEnds).toISOString(),
    discountEndsAt: DISCOUNT_ON ? new Date(discountEnds).toISOString() : null,
    discountPct: DISCOUNT_ON ? DISCOUNT_PCT : 0,
    discountBilling: DISCOUNT_BILLING,
    packDiscountPct: 0,
    trialActive: trial && now < trialEnds,
    // The notes above the chat they closed with the X (components/chat/PlanNotice.jsx). Kept with the account, so a
    // closed one never comes back, on any device (owner 2026-12-25).
    closedNotes: Array.isArray(user.closedNotes) ? user.closedNotes.filter((n) => typeof n === "string").slice(0, 10) : [],
    // Only once payments are set up: from the end of the free week for 48 hours.
    discountActive: DISCOUNT_ON && trial && now >= trialEnds && now < discountEnds,
  };
}

// A price after the offer's discount, as the "0.70"-style string checkout uses.
export const discounted = (price, pct = DISCOUNT_PCT) => (Math.round(Number(price) * (100 - pct)) / 100).toFixed(2);
