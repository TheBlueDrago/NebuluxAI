import React, { useState } from "react";
import { AlertTriangle, ExternalLink, KeySquare, Sparkles } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { showNotice } from "@/lib/dialogs";
import { PLANS_OPEN } from "@/lib/salesOpen";
import { COMPANIES } from "../../../cloudflare-lib/aiCompanies.js";

// Dashboard → AI: let visitors of your published site chat with an AI (window.NebuluxAI on the page). One of the
// owner's own AI keys answers (Dashboard → AI API), or Nebulux AI, paid from their prepaid API balance.
// Server: functions/.../site-ai.js and site-ai-keys.js, v1/site-chat.js. `ai` is what site-ai answered.
const MODELS = [["nebulux-ai", "Nebulux AI · cheapest"], ["galaxy", "Galaxy · 2x"], ["space", "Space · 3x"], ["nebula", "Nebula · strongest, 5x"]];

export default function SiteAI({ site, ai, setAi, onOpenKeys }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const b = ai.billing || {};
  const own = ai.using ? (ai.keys || []).find((k) => k.id === ai.using) : null;
  const send = async (fn, body, done) => {
    setBusy(true); setErr("");
    try {
      const d = (await base44.functions.invoke(fn, { site, ...body })).data;
      setAi((a) => ({ ...a, ...d }));
      if (done) showNotice(done);
    } catch (e) {
      const d = e?.response?.data || {};
      if (Array.isArray(d.keys)) setAi((a) => ({ ...a, on: d.on, using: d.using, keys: d.keys }));
      setErr(d.error || "Couldn't save. Please try again.");
    } finally {
      setBusy(false);
    }
  };
  const save = (patch, done) => {
    const next = { ...ai, ...patch };
    return send("site-ai", { action: "set", on: next.on, model: next.model, instructions: next.instructions }, done);
  };
  // Turning it on with an own key tries the key first, so visitors never meet one that doesn't work.
  const toggle = () =>
    ai.on ? save({ on: false })
      : own ? send("site-ai-keys", { action: "use", id: own.id }, `AI for visitors is on. It answers with your key ${own.name}.`)
      : save({ on: true }, "AI for visitors is on. Every answer is paid from your API balance.");
  const company = own && (own.company === "other" ? "that company" : COMPANIES[own.company]?.name);
  // Nebulux AI can only answer from a balance, and money can't be added to one while buying isn't open.
  const noBalance = !ai.using && (!b.agreed || !b.useApi);

  return (
    <div className="space-y-3">
      <div className="mb-4">
        <h2 className="text-[19px] font-semibold text-white">AI for visitors</h2>
        <p className="text-[13px] text-slate-400 mt-0.5">Let people on your website chat with an AI. To add a chat box, ask the AI in the designer: "add an AI assistant to my site".</p>
      </div>
      {err && <p role="alert" className="text-[13px] text-amber-300 break-words">{err}</p>}
      <div className="rounded-xl border border-slate-700/60 bg-slate-900/70 p-4 flex items-start gap-3">
        <Sparkles className="w-5 h-5 text-indigo-300 mt-0.5 shrink-0" />
        <div className="flex-1 min-w-0">
          <p className="text-[14px] font-semibold text-white">{ai.on ? "On: visitors can use the AI" : "Off"}</p>
          <p className="text-[12.5px] text-slate-400 mt-0.5 break-words">
            {own ? <>Your key <b className="text-slate-200">{own.name}</b> answers. {company[0].toUpperCase() + company.slice(1)} bills you for every answer.</>
              : ai.using ? "The owner's own AI key answers."
              : <>You pay for every answer from your API balance ({b.balanceText || "$0.00"} left). When it runs out, the AI stops answering until you add more.</>}
          </p>
          {own?.problem && <p role="alert" className="mt-2 flex items-start gap-2 text-[13px] text-amber-300"><AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" /> <span className="min-w-0">{own.problem}</span></p>}
        </div>
        <button role="switch" aria-checked={!!ai.on} aria-label="AI for visitors" disabled={busy} onClick={toggle} className={`w-11 h-6 rounded-full relative transition-colors shrink-0 ${ai.on ? "bg-blue-500" : "bg-slate-700"}`}>
          <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-[#fff] shadow transition-all ${ai.on ? "left-[22px]" : "left-0.5"}`} />
        </button>
      </div>
      {ai.mine !== false && (
        <div className="rounded-xl border border-slate-700/60 bg-slate-900/70 p-4 flex flex-wrap items-center gap-3">
          <KeySquare className="w-5 h-5 text-indigo-300 shrink-0" />
          <p className="flex-1 min-w-[180px] text-[13px] text-slate-300">{(ai.keys || []).length ? "Add, name and choose your own AI keys under AI API." : "Use your own AI key, from OpenAI, Anthropic, Google and others."}</p>
          <button type="button" onClick={onOpenKeys} className="rounded-lg border border-slate-600 px-3 py-1.5 text-[13px] font-medium text-slate-200 hover:bg-slate-800">{(ai.keys || []).length ? "Open AI API" : "Add your own key"}</button>
        </div>
      )}
      {noBalance && !PLANS_OPEN && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-[13px] text-amber-200">
          Adding money to an API balance isn't open yet, so Nebulux AI can't answer your visitors yet. Your own AI key can.
        </div>
      )}
      {noBalance && PLANS_OPEN && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-[13px] text-amber-200">
          Before Nebulux AI can answer: {!b.agreed && <>agree to API billing and add funds on the <a href="/api" target="_blank" rel="noopener" className="underline">Nebulux Platform <ExternalLink className="inline w-3 h-3" /></a>{!b.useApi && ", then "}</>}
          {!b.useApi && <>turn on <b>Settings → Usage → Use API key credits</b>.</>}
        </div>
      )}
      <div className="rounded-xl border border-slate-700/60 bg-slate-900/70 p-4 grid gap-3">
        {!ai.using && (
          <label className="text-[13px] text-slate-300">Model
            <select value={ai.model} disabled={busy} onChange={(e) => save({ model: e.target.value })} className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-[13.5px] text-white outline-none">
              {MODELS.map(([id, l]) => <option key={id} value={id}>{l}</option>)}
            </select>
          </label>
        )}
        <label className="text-[13px] text-slate-300">Instructions for your assistant
          <textarea key={site} defaultValue={ai.instructions} onBlur={(e) => e.target.value !== ai.instructions && save({ instructions: e.target.value })} rows={3} maxLength={2000} placeholder="Like: You help customers of Sunny Crumb Bakery with our menu, prices and opening hours." className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-[13.5px] text-white outline-none focus:border-indigo-500 resize-none" />
        </label>
        <p className="text-[11.5px] text-slate-500">Each visitor can send up to 8 messages a minute and 60 a day, and your site up to 300 an hour, so nobody can use up your money quickly.</p>
      </div>
    </div>
  );
}
