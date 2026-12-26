import React, { useEffect, useState } from "react";
import { Loader2, RotateCcw } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { askConfirm } from "@/lib/dialogs";
import { limitsState, resetsText } from "@/lib/creditRefresh";

// Monitor → a person: how much of their usage limits they've used (the 5-hour and weekly limits
// every AI shares, cloudflare-lib/creditSession.js), and a button that starts both over.
export default function LimitControls({ userId, name }) {
  const [data, setData] = useState(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const call = async (action) => {
    setBusy(true);
    setError("");
    setNote("");
    try {
      const r = await base44.functions.invoke("admin-credits", { userId, action });
      setData(r.data.credits);
      if (action === "reset") setNote("Done. Both limits start over, and their app shows it the next time it checks.");
    } catch (e) {
      setError(e?.response?.data?.error || "Could not load their limits.");
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    call("get");

  }, [userId]);

  if (!data) return error ? <p className="text-red-400 text-sm mt-5">{error}</p> : <div className="flex justify-center py-6 text-slate-500"><Loader2 className="w-5 h-5 animate-spin" /></div>;

  const s = data.limits ? limitsState(data.limits) : null;
  const rows = s ? [["5-hour limit", s.session, false], ["Weekly limit", s.week, true]] : [];
  return (
    <>
      <p className="text-slate-300 text-sm font-medium mt-5 mb-2">
        Usage limits <span className="text-slate-500 font-normal capitalize">· {data.plan} plan</span>
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {rows.map(([label, w, weekly]) => (
          <div key={label} className="bg-slate-800/60 border border-slate-700/50 rounded-xl px-3 py-2">
            <p className="text-[11px] text-slate-400">{label}</p>
            <p className="text-white text-sm font-semibold">{w.pct}% used</p>
            <div className="mt-1.5 h-1.5 rounded-full bg-slate-700 overflow-hidden" role="progressbar" aria-label={`${label}: ${w.pct}% used`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={w.pct}>
              <div className={`h-full rounded-full ${w.pct >= 90 ? "bg-red-400" : w.pct >= 75 ? "bg-amber-400" : "bg-indigo-400"}`} style={{ width: `${w.pct}%` }} />
            </div>
            <p className="text-[11px] text-slate-500 mt-1">{w.resetAt ? resetsText(w.resetAt, Date.now(), weekly) : "Starts with their next message"}</p>
          </div>
        ))}
      </div>
      {!s && <p className="text-slate-400 text-sm">Their limits couldn't be read just now.</p>}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button
          onClick={async () => {
            if (await askConfirm(`Reset both usage limits for ${name || "this account"}? They get their full 5-hour and weekly limits again.`)) call("reset");
          }}
          disabled={busy || !s}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 text-[#fff] text-xs font-medium hover:bg-indigo-500 disabled:opacity-50"
        >
          {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RotateCcw className="w-3.5 h-3.5" />} Reset limits
        </button>
        <span className="text-[11px] text-slate-500">Every AI shares these. To give someone a plan, use the plan buttons on their card.</span>
      </div>
      {note && <p role="status" className="text-emerald-300 text-sm mt-2">{note}</p>}
      {error && <p role="alert" className="text-red-400 text-sm mt-2">{error}</p>}
    </>
  );
}
