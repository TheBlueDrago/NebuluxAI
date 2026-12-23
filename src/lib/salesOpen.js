import { PAYMENTS_ON, PAYMENTS_OFF, ENTERPRISE_ON, ENTERPRISE_PAUSED } from "../../cloudflare-lib/payments.js";
// Plans can't be bought for now ("coming soon in later updates", owner,
// 2026-09-27). The Shop and Billing show them greyed out with a note. Checkout refuses too
// (SALES_OPEN in base44/functions/create-checkout). Set both to true to open buying again.
export const SALES_OPEN = false;
// Pro and Team can be bought (Stripe, cloudflare-lib/stripe.js) only once payments are turned on
// (cloudflare-lib/payments.js, owner 2026-12-21); usage credits and Enterprise come later.
export const PLANS_OPEN = PAYMENTS_ON;
export { PAYMENTS_ON, PAYMENTS_OFF };
// Enterprise is paused (Vidish, 2026-12-23): no applications, no "Contact sales", until ENTERPRISE_ON is true.
export { ENTERPRISE_ON, ENTERPRISE_PAUSED };
export const COMING_SOON = "These plans will be coming soon in later updates.";
