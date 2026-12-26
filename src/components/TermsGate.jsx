import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { ShieldCheck, Loader2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import BlackholeIcon from "@/components/BlackholeIcon";
import { signOut } from "@/lib/signOut";
import { LEGAL_VERSION, LEGAL_UPDATED_TEXT } from "../../cloudflare-lib/legalDate.js";

// The user agreement: the first time an account opens the app (and again if the Terms change a
// lot), it must be accepted before going further. Recorded on the server
// (functions/.../accept-terms.js); remembered on this device so it isn't asked for every visit.
const dayName = (iso) => new Date(iso).toLocaleDateString([], { month: "long", day: "numeric", year: "numeric" });
const seenKey = (id, v) => `nx-terms:${id}:${v}`;
// The agreement's version when the server can't be asked: the Terms' "Last updated" date (with a number when
// they changed twice that day).
const FALLBACK_VERSION = LEGAL_VERSION;

const POINTS = [
  "Nebulux AI is owned and operated by Nebulux LLC. If you pay for something and it arrives late or not at all, contact support@nebuluxai.com: if we can't deliver something you paid for, we refund what you paid for the part you didn't get. Payments are turned off right now.",
  "You're 13 or older. If you're under 18, a parent or guardian agrees to these terms with you. An account whose birthday is under 13 is deleted, and entering a false birthday breaks the terms.",
  "Be kind and safe: no bullying, hate, threats, adult content, scams or anything illegal, in chats or in websites and games you make.",
  "Never share passwords, card numbers or private details (your address, school or phone number) with the AI or on pages you publish. What you type to the AI goes to Google Gemini, or Cloudflare's AI when Gemini is busy, and Google may use it to improve its products. What's in apps you connect goes only to Cloudflare's AI, which doesn't learn from it.",
  "Your username is public: other people see it in games, on leaderboards and next to your comments. Pick a nickname, not your full real name.",
  "The AI can make mistakes. Check important answers, and don't rely on it for medical, legal or money decisions.",
  "Websites and games you publish are public. You're responsible for them, and we can take down anything that breaks the rules.",
  "We store your password only scrambled (hashed), so no one can read it, not even us. We never store card numbers. We never sell your data, including your birthday, password or other sign-in details. Monitor, our admin page, shows accounts, how much people use the AI, and published websites and games, never chats or messages. See the Privacy Policy for what we collect and why.",
];

export default function TermsGate({ user, onDone }) {
  const [need, setNeed] = useState(null); // null = checking, "" = fine, else the version to accept
  const [meta, setMeta] = useState({});
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!user?.id) return;
    let alive = true;
    base44.functions
      .invoke("accept-terms", { action: "get" })
      .then((r) => {
        if (!alive) return;
        const { accepted, returning, deadline } = r.data || {};
        // A reply without a version (an empty or odd answer) asks for the usual agreement,
        // instead of leaving the app covered by a spinner that never goes away.
        const version = (r.data && r.data.version) || FALLBACK_VERSION;
        setMeta({ returning, deadline });
        let seen = false;
        try {
          seen = localStorage.getItem(seenKey(user.id, version)) === "1";
        } catch {
          // Storage blocked: the server's answer decides.
        }
        setNeed(accepted || seen ? "" : version);
      })
      .catch(() => {
        // The check didn't answer: accepted on this device before is enough; otherwise ask.
        if (!alive) return;
        let seen = false;
        try {
          seen = localStorage.getItem(seenKey(user.id, FALLBACK_VERSION)) === "1";
        } catch {
          // Storage blocked.
        }
        setNeed(seen ? "" : FALLBACK_VERSION);
      });
    return () => {
      alive = false;
    };
  }, [user?.id]);

  useEffect(() => {
    if (need === "") onDone?.();
  }, [need, onDone]);

  // While it's open, the app behind it can't be clicked, tabbed to or typed in: no agreeing, no app.
  useEffect(() => {
    const root = document.getElementById("root");
    if (!root || !need) return;
    root.inert = true;
    root.setAttribute("aria-hidden", "true");
    return () => {
      root.inert = false;
      root.removeAttribute("aria-hidden");
    };
  }, [need]);

  if (!need) return null;

  // Not agreeing removes the account (after one clear warning): it's blocked and signed out, but nothing is
  // deleted for 12 months, so only the Nebulux owner can bring it back (Monitor → Removed accounts).
  const decline = async () => {
    if (!confirmDelete) return setConfirmDelete(true); // first press: show the warning
    setBusy(true);
    setErr("");
    try {
      await base44.functions.invoke("accept-terms", { action: "decline", confirmed: true });
      try {
        localStorage.clear();
        indexedDB.deleteDatabase("blackhole-designer");
      } catch {
        // Storage blocked: nothing saved to clear.
      }
      signOut("/");
    } catch {
      setErr("Couldn't remove the account right now. Try again, or contact support@nebuluxai.com.");
      setBusy(false);
    }
  };

  const accept = () => {
    setBusy(true);
    setErr("");
    base44.functions
      .invoke("accept-terms", { action: "accept", version: need })
      .then(() => {
        try {
          localStorage.setItem(seenKey(user.id, need), "1");
        } catch {
          // Fine: the server has it.
        }
        setNeed("");
      })
      .catch((e) => {
        // The agreement changed while it was open: read the new one.
        if (e?.response?.status === 409) {
          setErr(e.response.data?.error || "The terms were just updated. Reload the page and read them again.");
          return;
        }
        // They did agree; the server just didn't answer. Remember it here so they aren't stuck.
        try {
          localStorage.setItem(seenKey(user.id, need), "1");
        } catch {
          // Storage blocked.
        }
        setNeed("");
      })
      .finally(() => setBusy(false));
  };

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-4">
      <div role="dialog" aria-modal="true" aria-labelledby="terms-title" className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-2xl bg-slate-900 border border-slate-700 p-6 text-slate-200 shadow-2xl">
        <div className="flex items-center gap-3">
          <span className="w-11 h-11 rounded-xl overflow-hidden shrink-0">
            <BlackholeIcon className="w-full h-full" />
          </span>
          <div>
            <h2 id="terms-title" className="text-lg font-semibold text-white">{meta.returning ? "We updated our Terms and Privacy Policy" : "Welcome to Nebulux AI"}</h2>
            <p className="text-sm text-slate-400">{meta.returning ? `Updated ${need === LEGAL_VERSION ? LEGAL_UPDATED_TEXT : need}. Please read the new version and accept it to keep using Nebulux AI.` : "Before you start, please read and accept our user agreement."}</p>
          </div>
        </div>
        <ul className="mt-5 space-y-2.5 text-sm">
          {POINTS.map((p) => (
            <li key={p} className="flex gap-2.5">
              <ShieldCheck className="w-4 h-4 mt-0.5 shrink-0 text-emerald-400" />
              <span>{p}</span>
            </li>
          ))}
        </ul>
        <label className="mt-5 flex items-start gap-2.5 rounded-xl bg-slate-800/70 border border-slate-700 p-3 text-sm cursor-pointer">
          <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} className="mt-0.5 w-4 h-4 accent-indigo-500" />
          <span>
            I have read and agree to the{" "}
            <Link to="/terms" target="_blank" className="text-indigo-300 underline">
              Terms of Service
            </Link>{" "}
            and{" "}
            <Link to="/privacy" target="_blank" className="text-indigo-300 underline">
              Privacy Policy
            </Link>
            , and I understand that I take full responsibility for how I use Nebulux AI and for everything I make, publish or share with it. I'm allowed to use it (if I'm under 18, a parent or guardian said yes).
          </span>
        </label>
        {meta.deadline && (
          <p className="mt-3 rounded-lg bg-amber-500/10 border border-amber-400/30 px-3 py-2 text-xs text-amber-200">
            Please accept by <b>{dayName(meta.deadline)}</b>. Accounts that don't accept within 30 days count as inactive and may be deleted.
          </p>
        )}
        {confirmDelete && (
          <div role="alert" className="mt-3 rounded-xl bg-red-500/10 border border-red-500/40 p-3 text-sm text-red-200">
            <p className="font-semibold">Remove your account?</p>
            <p className="mt-1 text-xs">
              If you don't agree, your Nebulux AI account is removed and you're signed out. You won't be able to sign in or make a new account with this email address for 12 months, and only the Nebulux team can bring the account back. After 12 months it's deleted. Press <b>Yes, remove my account</b> to confirm, or <b>Go back</b>.
            </p>
            <div className="mt-2 flex gap-2">
              <button type="button" disabled={busy} onClick={decline} className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 hover:bg-red-500 px-3 py-1.5 text-xs font-semibold text-[#fff] disabled:opacity-50">
                {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />} Yes, remove my account
              </button>
              <button type="button" disabled={busy} onClick={() => setConfirmDelete(false)} className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs text-slate-200 hover:bg-slate-700">
                Go back
              </button>
            </div>
          </div>
        )}
        {err && <p className="mt-3 text-sm text-red-400">{err}</p>}
        <div className="mt-5 flex flex-col-reverse sm:flex-row gap-2 sm:justify-end">
          <button
            type="button"
            onClick={decline}
            disabled={busy}
            className="px-4 py-2.5 rounded-lg text-sm text-slate-400 hover:text-red-300 hover:bg-slate-800"
          >
            I don't agree (remove my account)
          </button>
          <button
            type="button"
            disabled={!checked || busy}
            onClick={accept}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-sm font-semibold text-[#fff] disabled:opacity-40"
          >
            {busy && <Loader2 className="w-4 h-4 animate-spin" />} Accept and continue
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
