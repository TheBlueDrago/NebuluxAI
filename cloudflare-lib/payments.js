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
