// Discount promo codes: what they can apply to and how they change a price. No imports, so
// the app (Subscriptions, Billing, the admin Promo Codes page) and the server (promos.js, stripe.js) share it.

// What a discount code can make cheaper: plans. Usage credits are never discounted (create-checkout.js).
export const DISCOUNT_TARGETS = [
  { id: "plans", label: "All plans" },
  { id: "pro", label: "Pro plan" },
  { id: "team", label: "Team plan" },
];
const PLAN_IDS = ["pro", "team"];

// (Older codes for "all" mean every plan.)
export const targetLabel = (id) => (DISCOUNT_TARGETS.find((t) => t.id === id) || DISCOUNT_TARGETS[0]).label;

// Does a code for `target` apply to this product?
export function discountApplies(target, productId) {
  const id = String(productId || "");
  return PLAN_IDS.includes(id) && (target === "plans" || target === "all" || target === id);
}

// Payments can't be under $0.50, so no discount takes a price below that.
export const MIN_PRICE = 0.5;
export const discountedPrice = (price, pct) =>
  pct > 0 ? Math.max(MIN_PRICE, Math.round(Number(price) * (100 - pct)) / 100) : Number(price);

// Checkout adds this to the name of a purchase made with a code, so each person uses it once.
export const promoTag = (code) => `promo ${String(code || "").toUpperCase()}`;
