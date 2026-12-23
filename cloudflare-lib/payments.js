// Every payment on Nebulux AI, Nebulux Orbit and the sites people publish is OFF until the owner says
// payments are set up (owner, 2026-12-21: "I don't want people to get scammed, and me too").
// While PAYMENTS_ON is false no checkout, add-funds, plan purchase or billing page starts, even if
// Stripe keys are added in Cloudflare: stripeReady() in stripe.js checks this first, and the
// buttons in the app are greyed out (src/lib/salesOpen.js and usageCredits.js read the same switch).
// To turn payments on: change false to true below, push, and try every checkout once with Stripe's test keys.
export let PAYMENTS_ON = false;
export const PAYMENTS_OFF = "Payments are turned off until they're set up. Nothing was charged.";

// For scripts/test-stripe-checkout.mjs only, so the checkout code stays tested for the day payments
// open. Nothing in functions/ or src/ calls it (the test checks that).
export function setPaymentsForTests(on) {
  PAYMENTS_ON = !!on;
}

// Enterprise is PAUSED until Vidish says to turn it back on (2026-12-23). While ENTERPRISE_ON is false:
// - nobody can apply (the enterprise function refuses, and the /enterprise page shows "paused" with no form);
// - no application can be approved and no Enterprise plan turned on, not even from Monitor (admin-grant.js);
// - every "Contact sales" / "Apply" button and link is greyed out or hidden (src/lib/salesOpen.js reads this).
// Enterprise also needs payments (PAYMENTS_ON above) before anyone can pay for it.
// To turn Enterprise back on: change false to true below, push, and check the /enterprise page once.
export let ENTERPRISE_ON = false;
export const ENTERPRISE_PAUSED = "Enterprise is paused for now, so we aren't taking applications. Nothing was sent or charged.";

// For scripts/test-enterprise.mjs only (the same rule as setPaymentsForTests).
export function setEnterpriseForTests(on) {
  ENTERPRISE_ON = !!on;
}
