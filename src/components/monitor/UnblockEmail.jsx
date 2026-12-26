import React, { useState } from "react";
import { base44 } from "@/api/base44Client";

// Monitor: someone who was suspended or banned and then deleted their account can't sign up again with the same
// email for a while (cloudflare-lib/banblock.js). Only a scrambled code of the address is kept, so there's no list
// to show: type the address here to let it sign up again.
export default function UnblockEmail() {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const lift = async (e) => {
    e.preventDefault();
    if (!email.trim() || busy) return;
    setBusy(true);
    setNote("");
    try {
      const r = await base44.functions.invoke("admin-grant", { action: "unblock-email", email: email.trim() });
      setNote(r.data?.was ? "Done. That email can sign up again." : "That email isn't blocked this way. If the account is in the removed list, press Restore there.");
      if (r.data?.was) setEmail("");
    } catch (err) {
      setNote(err?.response?.data?.error || "That didn't work. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="w-full max-w-3xl mt-6">
      <button onClick={() => setOpen((v) => !v)} aria-expanded={open} className="text-left text-slate-400 text-sm hover:text-slate-200">
        Let someone back in who deleted their banned account
      </button>
      {open && (
        <form onSubmit={lift} className="mt-3 flex flex-wrap items-center gap-2">
          <input
            type="email"
            aria-label="Email to let back in"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Their email"
            className="min-w-0 flex-1 bg-slate-800 border border-slate-700/60 rounded-lg px-3 py-2 text-sm text-white outline-none"
          />
          <button type="submit" disabled={busy || !email.trim()} className="px-4 py-2 rounded-lg bg-emerald-700 text-[#fff] text-sm font-medium hover:bg-emerald-600 disabled:opacity-50">
            Let them sign up
          </button>
          {note && <p className="w-full text-sm text-slate-300" aria-live="polite">{note}</p>}
        </form>
      )}
    </div>
  );
}
