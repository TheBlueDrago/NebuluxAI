import React from "react";
import { Link } from "react-router-dom";
import { ChevronDown } from "lucide-react";
import PublicLayout from "@/components/PublicLayout";
import PricingCards from "@/components/landing/PricingCards";
import { PLANS_OPEN } from "@/lib/salesOpen";
import { FREE_USAGE, ALL_PLANS_SAME } from "@/lib/publicPlans";

const QUESTIONS = [
  ["Is there a free trial?", "Yes. Every new account gets a free week of Pro, with no credit card needed. When the week ends you're back on the Free plan" + (PLANS_OPEN ? ", unless you choose to buy Pro" : "") + ". One free week per person."],
  ["What are the usage limits?", "Every AI and chat shares two limits, counted in tokens (about 4 letters each): one that resets 5 hours after your first message, and a weekly one that resets every Thursday at 8:00 AM Central time. Upgrading resets both straight away. Free gives you " + FREE_USAGE + "." + (ALL_PLANS_SAME ? " Right now the limits are the same on every plan." : " Paid plans get higher limits.") + " Your message, the reply and the AI's thinking count; your earlier chat history doesn't. Longer replies, more thinking and stronger AIs use more."],
  ["What are Galaxy, Space and Nebula?", "The stronger AIs: Galaxy for programming, and Space and Nebula for more detailed websites, games and writing. They come with Pro, Team and Enterprise, and with the free week of Pro. On the Free plan you can use Nebulux AI. They share the same usage limits as Nebulux AI but use more of them: Galaxy 1.5 times as much, Space twice and Nebula three times."],
  ["Can I pay yet?", "Not yet. Payments are turned off until they're set up, so nothing can be bought or charged. We will never ask you to pay by email, chat or a link outside our sites; if anyone does, it's a scam."],
  ["Is paying safe?", "Yes. Once payments open, you pay on our payment provider's secure checkout page, so we never see or store your card number, and prices are set on our server, not in your browser. Plans are monthly or yearly."],
  ["Can I cancel?", "Yes. Plans are monthly, or yearly with 20% off (yearly plans keep the same usage limits, just at a lower price). If you stop paying you go back to the Free plan when your month or year ends, and keep your account."],
  ["How does the Team plan work?", "The person who buys it can add up to 2 more people by email. Everyone has their own account and their own usage limits, and the whole team is on one bill."],
  ["Do you take a cut when I sell things?", "Yes, 5% of each sale made through Buy buttons on your site, to pay for checkout and hosting. Selling is coming soon: buy buttons are switched off for now, so nothing can be sold or charged yet."],
];

// Public pricing: the same Free / Pro / Team cards as the welcome page, with answers.
export default function Pricing() {
  return (
    <PublicLayout title="Pricing">
      <section className="text-center pt-10 pb-12">
        <h1 className="text-4xl sm:text-6xl font-bold text-white">Simple prices</h1>
        <p className="mt-4 text-slate-400 text-lg max-w-xl mx-auto">{PLANS_OPEN
            ? "Start free. Pro is $15 a month, Team is $20 a month for up to 3 people, or pay yearly and save 20%. Usage credits keep you going when you hit your 5-hour limit."
            : "Start free. Paid plans are coming soon: Pro will be $15 a month and Team $20 a month for up to 3 people (or pay yearly and save 20%), and usage credits to keep going past your 5-hour limit are coming too."}</p>
      </section>
      <PricingCards />
      <section className="mt-20 max-w-3xl mx-auto">
        <h2 className="text-center text-3xl font-bold text-white">Pricing questions</h2>
        <div className="mt-8 divide-y divide-slate-800 border-y border-slate-800">
          {QUESTIONS.map(([q, a]) => (
            <details key={q} className="group py-4">
              <summary className="flex items-center justify-between gap-4 cursor-pointer list-none text-lg font-medium text-white">
                {q}
                <ChevronDown className="w-5 h-5 text-slate-400 shrink-0 transition-transform group-open:rotate-180" />
              </summary>
              <p className="mt-3 text-slate-400">{a}</p>
            </details>
          ))}
        </div>
        <p className="text-center mt-8 text-slate-400">
          Something else? <Link to="/contact?topic=billing" className="text-indigo-300 hover:text-indigo-200">Contact us</Link>
          {" · "}
          <Link to="/safety" className="text-indigo-300 hover:text-indigo-200">How we keep you safe</Link>
        </p>
      </section>
    </PublicLayout>
  );
}
