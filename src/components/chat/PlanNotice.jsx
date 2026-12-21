import React, { useState } from "react";
import { Sparkles, Clock, X } from "lucide-react";
import { useAppShell } from "@/components/AppShellContext";
import { TRIAL_WORDS } from "../../../cloudflare-lib/offers.js";

const HOUR = 3600000;
const seen = (key) => {
  try {
    return localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
};
const remember = (key) => {
  try {
    localStorage.setItem(key, "1");
  } catch {
    // Storage blocked: it just shows again next time.
  }
};
function left(iso) {
  const h = Math.max(0, Math.round((new Date(iso).getTime() - Date.now()) / HOUR));
  return h >= 48 ? `${Math.round(h / 24)} days` : h >= 1 ? `${h} hour${h === 1 ? "" : "s"}` : "less than an hour";
}

// A short note above the chat about the new-member offer: the free Pro week starting and its last day
// (the words are the owner's, cloudflare-lib/offers.js TRIAL_WORDS). The discount note after the week only
// shows once payments are set up (offers.js DISCOUNT_ON). Each can be closed and stays closed.
export default function PlanNotice() {
  const { credits, goPlans } = useAppShell();
  const [, rerender] = useState(0);
  const { planSource, planEndsAt, offer } = credits;
  if (!offer) return null;

  let note = null;
  if (planSource === "trial" && planEndsAt) {
    const lastDay = new Date(planEndsAt).getTime() - Date.now() <= 24 * HOUR;
    note = lastDay
      ? {
          key: `bh-note-trial-ending:${planEndsAt}`,
          icon: Clock,
          text: `Your free week of Pro ends in ${left(planEndsAt)}. After that you're back on the Free plan, unless you choose to buy Pro.`,
          action: "See plans",
        }
      : {
          key: `bh-note-trial-start:${planEndsAt}`,
          icon: Sparkles,
          text: `${TRIAL_WORDS} No card needed. It lasts ${left(planEndsAt)}, then you're back on the Free plan unless you choose to buy Pro. ZIP downloads and connecting a GitHub repo aren't part of the free week.`,
        };
  } else if (offer.discountAvailable) {
    note = {
      key: `bh-note-offer:${offer.discountEndsAt}`,
      icon: Sparkles,
      text: `New-member offer: ${offer.discountPct}% off a monthly plan, for ${left(offer.discountEndsAt)}. Not for yearly plans or usage credits.`,
      action: "See plans",
    };
  }
  if (!note || seen(note.key)) return null;

  const close = () => {
    remember(note.key);
    rerender((n) => n + 1);
  };
  const Icon = note.icon;
  return (
    // Top margin on phones clears the menu and account buttons fixed at the top of the screen.
    <div className="w-full max-w-3xl px-3 sm:px-4 mb-3 mt-14 sm:mt-0">
      <div className="flex items-start gap-3 rounded-2xl border border-amber-400/40 bg-gradient-to-r from-amber-500/15 to-fuchsia-500/10 px-4 py-3">
        <Icon className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
        <p className="flex-1 text-sm text-slate-200">{note.text}</p>
        {note.action && (
          <button onClick={goPlans} className="shrink-0 px-3 py-1.5 rounded-lg bg-white text-slate-900 text-xs font-semibold hover:bg-slate-200">
            {note.action}
          </button>
        )}
        <button onClick={close} className="shrink-0 p-1 text-slate-400 hover:text-white" aria-label="Close">
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
