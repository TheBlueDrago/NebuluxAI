import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowLeft, Loader2, Trash2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { signOut } from "@/lib/signOut";
import TeamMembership from "@/components/TeamMembership";
import TwoStepPanel from "@/components/profile/TwoStepPanel";
import PublishedSites from "@/components/profile/PublishedSites";
import PublishedGames from "@/components/profile/PublishedGames";
import SubscriptionPanel from "@/components/profile/SubscriptionPanel";
import useEscape from "@/hooks/useEscape";
import useDialogFocus from "@/hooks/useDialogFocus";
import { useAppShell } from "@/components/AppShellContext";

// The small window for one account job at a time, opened from Settings (components/ClaudeSettings.jsx): two-step
// sign-in, published websites, published games, subscription and team, and deleting the account. Back returns to
// where it was opened from.
export default function Profile({ open, onClose, onBack, initialView = "" }) {
  const back = () => (onBack ? onBack() : onClose());
  const { currentUser, planShown } = useAppShell();
  useEscape(open, onClose);
  const dialogRef = useDialogFocus(open);
  const [view, setView] = useState("");
  useEffect(() => {
    if (open) setView(initialView);
  }, [open, initialView]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            initial={{ scale: 0.95, opacity: 0, y: 10 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.95, opacity: 0, y: 10 }}
            transition={{ type: "spring", stiffness: 300, damping: 25 }}
            onClick={(e) => e.stopPropagation()}
            // Never taller than the screen: on small phones the longer views scroll inside the window instead of
            // being cut off.
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-label="Account and settings"
            className="claude-modal w-full max-w-md max-h-[calc(100dvh-2rem)] bg-slate-900 border border-slate-700/60 rounded-2xl shadow-2xl overflow-y-auto overscroll-contain outline-none"
          >
            {view === "membership" ? (
              <TeamMembership onBack={() => setView("subscription")} />
            ) : view === "delete" ? (
              <DeleteAccount onBack={back} />
            ) : view === "twostep" ? (
              <TwoStepPanel onBack={back} />
            ) : view === "subscription" ? (
              <SubscriptionPanel onBack={back} onManagePeople={() => setView("membership")} />
            ) : view === "sites" ? (
              <PublishedSites user={currentUser} plan={planShown} onBack={back} />
            ) : view === "games" ? (
              <PublishedGames user={currentUser} onBack={back} />
            ) : null}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// Settings, Account, Delete account. What is deleted: functions/delete-account.js (cloudflare-lib/accountdelete.js).
function DeleteAccount({ onBack }) {
  const { credits } = useAppShell();
  const [text, setText] = useState("");
  const [ack, setAck] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // The box shows capitals whatever's typed, so "delete" has to count too.
  const ready = ack && text.trim().toUpperCase() === "DELETE";

  const go = async () => {
    setError("");
    setBusy(true);
    try {
      // Sites, games and drafts first (they live outside the User record); if that
      // fails, stop so nothing is left behind without an account to manage it.
      await base44.functions.invoke("delete-my-content");
      await base44.functions.invoke("delete-account");
      // Chats, designer projects and images are kept in this browser; clear them too.
      try {
        localStorage.clear();
        indexedDB.deleteDatabase("blackhole-designer");
      } catch {
        // Storage blocked: nothing saved to clear.
      }
      signOut("/");
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || "Couldn't delete your account. Please try again.");
      setBusy(false);
    }
  };

  return (
    <div className="p-6">
      <button onClick={onBack} className="flex items-center gap-1.5 text-slate-400 text-sm hover:text-slate-200 transition-colors mb-4">
        <ArrowLeft className="w-4 h-4" /> Back
      </button>
      <div className="flex items-center gap-2 mb-3">
        <Trash2 className="w-5 h-5 text-red-400" />
        <h3 className="text-lg font-semibold text-white">Delete account</h3>
      </div>
      <p className="text-sm text-slate-300 mb-3 leading-relaxed">
        This permanently deletes your account and what's in it: your chats, published websites and games, game progress, friends and messages, comments, connected apps and your Nebulux Orbit data, and the chats and
        projects saved in this browser. This can't be undone.
      </p>
      <p className="text-sm text-slate-400 mb-4 leading-relaxed">
        Want to keep a copy? Use Download my data in Settings → Security first. A Nebula Royale or Nebula Brawl player account is separate: you delete that one in Nebula Royale's own settings.
      </p>
      {credits?.planSource === "paid" && (
        <p className="text-xs text-amber-200/90 bg-amber-500/10 border border-amber-400/30 rounded-xl px-3 py-2 mb-4 leading-relaxed">
          You're paying for a plan, and deleting your account doesn't cancel the payment by itself.{" "}
          <a href="/contact?topic=billing" className="underline hover:text-white">Contact us</a> to cancel it first.
        </p>
      )}
      <label htmlFor="nx-delete-word" className="text-xs text-slate-400">
        Type <span className="font-semibold text-red-400">DELETE</span> to confirm
      </label>
      <input
        id="nx-delete-word"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="DELETE"
        className="w-full mt-1 mb-3 bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-red-500 transition-colors uppercase tracking-wide"
      />
      <label className="flex items-start gap-2 text-xs text-slate-300 mb-3 cursor-pointer">
        <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} className="mt-0.5 w-4 h-4 rounded border-slate-600 bg-slate-800 accent-red-500 shrink-0" />
        <span>I understand this is permanent and can't be undone.</span>
      </label>
      {error && <p className="text-sm text-red-400 mb-2" role="alert">{error}</p>}
      <button
        onClick={go}
        disabled={busy || !ready}
        className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-red-700 text-[#fff] font-medium hover:bg-red-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />} Delete account
      </button>
    </div>
  );
}
