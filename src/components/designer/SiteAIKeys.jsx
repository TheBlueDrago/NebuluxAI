import React, { useEffect, useRef, useState } from "react";
import { AlertTriangle, Check, ExternalLink, Eye, EyeOff, FlaskConical, KeySquare, Loader2, Lock, Plus } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { askConfirm, askText } from "@/lib/dialogs";
import { COMPANIES, COMPANY_IDS, companyLabel, companyOfKey, cleanKey, pageHasAI, DAILY_CHOICES, MAX_KEYS, MAX_NAME } from "../../../cloudflare-lib/aiCompanies.js";

// Website Designer → Dashboard → AI API: the owner's own keys for AI companies, each with a name they choose. The one
// they pick answers their website's visitors. A key goes to the server once and never comes back: this only ever has
// its name, company, model and last four characters (functions/site-ai-keys.js, cloudflare-lib/siteaikeys.js).
const INPUT = "mt-1 w-full min-w-0 rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-[13.5px] text-white outline-none focus:border-indigo-500 disabled:opacity-60";
const QUIET = "rounded-lg border border-slate-600 px-3 py-1.5 text-[13px] font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-40";
const PRIMARY = "inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-3 py-1.5 text-[13px] font-medium text-white disabled:opacity-40";
const LINK = "text-indigo-300 hover:underline inline-flex items-center gap-1";
const nameOf = (company) => (COMPANIES[company] && company !== "other" ? COMPANIES[company].name : "the company");
const dayText = (iso) => (iso ? new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : "");

// The key itself is typed here: hidden like a password, with a button to look at it.
function KeyField({ value, onChange, label, autoFocus }) {
  const [peek, setPeek] = useState(false);
  return (
    <span className="relative block">
      <input aria-label={label} autoFocus={autoFocus} value={value} onChange={(e) => onChange(e.target.value)} type={peek ? "text" : "password"} autoComplete="off" spellCheck={false} data-1p-ignore data-lpignore="true" placeholder="Paste the key" className={`${INPUT} pr-10 font-mono`} />
      <button type="button" onClick={() => setPeek((p) => !p)} aria-label={peek ? "Hide the key" : "Show the key"} className="absolute right-1 top-1 h-[37px] w-9 grid place-items-center text-slate-400 hover:text-white">
        {peek ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
      </button>
    </span>
  );
}

// Which of the company's models answers. `list`: the models this key can use; empty when the company doesn't say, so
// its name is typed.
function ModelPicker({ k, list, busy, onPick, onCancel }) {
  const about = COMPANIES[k.company] || {};
  const names = list && list.length ? list : (about.models || []).map((id) => ({ id, name: id }));
  const [typing, setTyping] = useState(!list || !list.length);
  const [typed, setTyped] = useState(k.model || (about.models || [])[0] || "");
  return (
    <div className="mt-3 rounded-lg border border-indigo-500/40 bg-indigo-500/5 p-3">
      <label className="block text-[13px] text-slate-300">
        {k.model ? "Model" : "Pick the model that answers"}
        {typing ? (
          <input value={typed} onChange={(e) => setTyped(e.target.value)} onKeyDown={(e) => e.key === "Enter" && typed.trim() && onPick(typed)} list={`models-${k.id}`} maxLength={120} placeholder="The model's exact name" autoComplete="off" spellCheck={false} disabled={busy} className={`${INPUT} font-mono`} />
        ) : (
          <select value={names.some((m) => m.id === k.model) ? k.model : ""} disabled={busy} onChange={(e) => (e.target.value === "\u0000" ? setTyping(true) : onPick(e.target.value))} className={INPUT}>
            <option value="" disabled>{k.model || "Pick a model"}</option>
            {names.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            <option value={"\u0000"}>Another model (type its name)</option>
          </select>
        )}
      </label>
      {typing && <datalist id={`models-${k.id}`}>{names.map((m) => <option key={m.id} value={m.id} />)}</datalist>}
      <p className="mt-2 text-[12px] text-slate-400">
        Bigger models are smarter, but cost more for every answer. {k.company === "other" ? "The company's" : `${nameOf(k.company)}'s`} website has the prices.
        {about.modelPage && <> <a href={about.modelPage} target="_blank" rel="noopener noreferrer" className={LINK}>See its models <ExternalLink className="w-3 h-3" /></a></>}
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        {typing && <button type="button" disabled={busy || !typed.trim()} onClick={() => onPick(typed)} className={PRIMARY}>{busy && <Loader2 className="w-4 h-4 animate-spin" />} Save model</button>}
        {onCancel && <button type="button" onClick={onCancel} className={QUIET}>Cancel</button>}
      </div>
    </div>
  );
}

export default function SiteAIKeys({ site, html, ai, setAi, onUseNebulux }) {
  const keys = ai.keys || [];
  const [busy, setBusy] = useState(""); // what's running, like "test <id>"
  const [note, setNote] = useState({}); // { id, bad, text }: what the last action on a key said
  const [models, setModels] = useState({}); // id -> the models that key can use
  const [picking, setPicking] = useState(""); // the key whose model is being changed
  const [renewing, setRenewing] = useState({ id: "", key: "" }); // the key being replaced
  const [form, setForm] = useState({ name: "", company: "", key: "", url: "" });
  const [adding, setAdding] = useState(false);
  const [formErr, setFormErr] = useState("");
  const inUse = ai.on ? keys.find((k) => k.id === ai.using) : null;
  // A key that was just added sits below the others: bring it, and its models, into view (phones).
  const fresh = useRef(null), formBox = useRef(null);
  const [added, setAdded] = useState("");
  useEffect(() => {
    if (added && fresh.current) fresh.current.scrollIntoView({ block: "nearest" });
  }, [added]);
  useEffect(() => {
    if (adding && formBox.current) formBox.current.scrollIntoView({ block: "nearest" });
  }, [adding]);

  // -> the answer, or { error } in words that can be shown. The list is kept up to date either way.
  const call = async (what, body) => {
    setBusy(what);
    const take = (d) => {
      if (d && Array.isArray(d.keys)) setAi((a) => ({ ...a, on: d.on, using: d.using, keys: d.keys }));
      return d || {};
    };
    try {
      return take((await base44.functions.invoke("site-ai-keys", { site, ...body })).data);
    } catch (e) {
      const d = take(e?.response?.data);
      return { ...d, error: d.error || "Couldn't reach Nebulux AI. Check your connection and try again." };
    } finally {
      setBusy("");
    }
  };
  const act = async (k, action, more = {}) => {
    setNote({});
    const d = await call(`${action} ${k.id}`, { action, id: k.id, ...more });
    if (d.error) setNote({ id: k.id, bad: true, text: d.error });
    return d;
  };

  const add = async (e) => {
    e.preventDefault();
    setFormErr("");
    const d = await call("add", { action: "add", ...form });
    if (d.error) {
      setFormErr(d.error);
      return; // what they typed stays
    }
    setForm({ name: "", company: "", key: "", url: "" });
    setAdding(false);
    setModels((m) => ({ ...m, [d.added]: d.models || [] }));
    setPicking(d.added);
    setAdded(d.added);
  };
  // Many keys say whose they are, so the company fills itself in.
  const typeKey = (key) => {
    const from = companyOfKey(cleanKey(key));
    setForm((f) => ({ ...f, key, company: from || f.company }));
  };
  const changeModel = async (k) => {
    setNote({});
    if (!models[k.id]) {
      const d = await act(k, "models");
      if (d.error) return;
      setModels((m) => ({ ...m, [k.id]: d.models || [] }));
    }
    setPicking(k.id);
  };
  const pick = async (k, model) => {
    const d = await act(k, "set", { model });
    if (!d.error) setPicking("");
  };
  const use = async (k) => {
    const d = await act(k, "use");
    if (!d.error) setNote({ id: k.id, text: `It works, and answers your visitors now. It said: "${d.said}"` });
  };
  const test = async (k) => {
    const d = await act(k, "test");
    if (!d.error) setNote({ id: k.id, text: `It works. It said: "${d.said}"` });
  };
  const rename = async (k) => {
    const name = await askText("Name this key", { defaultValue: k.name, maxLength: MAX_NAME, confirmLabel: "Save" });
    if (name != null && name.trim() && name.trim() !== k.name) act(k, "set", { name });
  };
  const renew = async (k) => {
    const d = await act(k, "replace", { key: renewing.key });
    if (d.error) return;
    setRenewing({ id: "", key: "" });
    setModels((m) => ({ ...m, [k.id]: d.models || [] }));
    setNote({ id: k.id, text: "Saved. The new key works, and the old one is gone from here." });
  };
  const remove = async (k) => {
    const from = nameOf(k.company);
    if (await askConfirm(`Delete "${k.name}"?${inUse?.id === k.id ? " It answers your visitors now, so your website's AI stops answering." : ""} It's deleted from Nebulux AI. If you don't need it anywhere, delete it at ${from} too.`, { confirmLabel: "Delete", danger: true })) act(k, "delete");
  };

  const hasBuiltIn = /\bNebuluxAI\b/.test(html || "");
  const formOpen = adding || !keys.length;
  const company = COMPANIES[form.company];
  // The day's count starts again at midnight UTC: said in their own time.
  const resets = new Date(Date.UTC(2026, 0, 1)).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });

  return (
    <div className="space-y-3">
      <div className="mb-4">
        <h2 className="text-[19px] font-semibold text-white">AI API</h2>
        <p className="text-[13px] text-slate-400 mt-0.5">Let your own AI key answer the visitors of this website: OpenAI, Anthropic, Google and others. That company bills you for the answers.</p>
      </div>

      <p role="status" className="flex items-start gap-2 rounded-xl border border-slate-700/60 bg-slate-900/70 px-4 py-3 text-[13.5px] text-slate-200">
        <KeySquare className={`w-4 h-4 mt-0.5 shrink-0 ${inUse ? "text-emerald-400" : "text-slate-400"}`} />
        <span className="min-w-0 break-words">
          {inUse ? <>Visitors get answers with your key <b>{inUse.name}</b>.</>
            : ai.on ? "Visitors get answers from Nebulux AI, paid from your API balance. To use a key instead, press Use for visitors."
            : keys.length ? "Your website's AI is off. Press Use for visitors on a key to turn it on."
            : "Add a key, then your website's AI can answer visitors with it."}
        </span>
      </p>
      {!hasBuiltIn && (
        <p className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-[13px] text-amber-200">
          {pageHasAI(html)
            ? "This website talks to an AI company from its own code, so your key here can't answer yet. Ask the AI in the designer: \"use the built-in AI for the chat\", then publish."
            : "This website has no AI chat yet. Ask the AI in the designer: \"add an AI assistant to my site\", then publish."}
        </p>
      )}

      {keys.map((k) => {
        const mine = (w) => busy === `${w} ${k.id}`;
        const using = inUse?.id === k.id;
        return (
          <div key={k.id} ref={k.id === added ? fresh : null} className="rounded-xl border border-slate-700/60 bg-slate-900/70 p-4">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <p className="min-w-0 max-w-full truncate text-[14.5px] font-semibold text-white">{k.name}</p>
              {using && <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11.5px] font-medium text-emerald-400"><Check className="w-3 h-3" /> Answers visitors</span>}
            </div>
            <p className="mt-0.5 text-[12.5px] text-slate-400 break-words">
              {k.company === "other" ? k.base : companyLabel(k.company)}{k.lastFour ? ` · ends in ${k.lastFour}` : ""} · added {dayText(k.added)}
            </p>
            {k.model && picking !== k.id && (
              <p className="mt-2 text-[13px] text-slate-300 break-words">
                Model: <span className="font-mono text-[12.5px] text-white">{k.model}</span>{" "}
                <button type="button" disabled={!!busy} onClick={() => changeModel(k)} className="ml-1 text-indigo-300 hover:underline disabled:opacity-40">{mine("models") ? "Loading…" : "Change"}</button>
              </p>
            )}
            {!k.model && picking !== k.id && (
              <button type="button" disabled={!!busy} onClick={() => changeModel(k)} className={`${PRIMARY} mt-3`}>{mine("models") && <Loader2 className="w-4 h-4 animate-spin" />} Pick a model</button>
            )}
            {picking === k.id && <ModelPicker k={k} list={models[k.id]} busy={!!busy} onPick={(m) => pick(k, m)} onCancel={k.model ? () => setPicking("") : null} />}
            {k.model && (
              <label className="mt-2 flex flex-wrap items-center gap-2 text-[13px] text-slate-300">
                At most
                <select aria-label={`Answers a day with ${k.name}`} value={k.daily} disabled={!!busy} onChange={(e) => act(k, "set", { daily: Number(e.target.value) })} className="rounded-lg bg-slate-950 border border-slate-700 px-2 py-1 text-[13px] text-white outline-none focus:border-indigo-500">
                  {DAILY_CHOICES.map((n) => <option key={n} value={n}>{n.toLocaleString()}</option>)}
                </select>
                answers a day <span className="text-slate-400">({k.today.toLocaleString()} today)</span>
              </label>
            )}
            {k.problem && note.id !== k.id && <p role="alert" className="mt-3 flex items-start gap-2 text-[13px] text-amber-300"><AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" /> <span className="min-w-0 break-words">{k.problem}</span></p>}
            {note.id === k.id && (
              <p role={note.bad ? "alert" : "status"} className={`mt-3 flex items-start gap-2 text-[13px] ${note.bad ? "text-amber-300" : "text-emerald-400"}`}>
                {note.bad ? <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" /> : <Check className="w-4 h-4 mt-0.5 shrink-0" />} <span className="min-w-0 break-words">{note.text}</span>
              </p>
            )}
            {renewing.id === k.id ? (
              <form onSubmit={(e) => { e.preventDefault(); renew(k); }} className="mt-3 rounded-lg border border-slate-700 p-3">
                <span className="text-[13px] text-slate-300">New key from {nameOf(k.company)}</span>
                <KeyField autoFocus label={`New key for ${k.name}`} value={renewing.key} onChange={(key) => setRenewing({ id: k.id, key })} />
                <div className="mt-2 flex gap-2">
                  <button disabled={!!busy || !renewing.key.trim()} className={PRIMARY}>{mine("replace") && <Loader2 className="w-4 h-4 animate-spin" />} Save new key</button>
                  <button type="button" onClick={() => setRenewing({ id: "", key: "" })} className={QUIET}>Cancel</button>
                </div>
              </form>
            ) : (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {using ? (
                  <button type="button" disabled={!!busy} onClick={() => act(k, "stop")} className={QUIET}>{mine("stop") ? "Stopping…" : "Stop answering"}</button>
                ) : (
                  <button type="button" disabled={!!busy || !k.model} onClick={() => use(k)} className={k.model ? PRIMARY : QUIET}>{mine("use") && <Loader2 className="w-4 h-4 animate-spin" />} {mine("use") ? "Trying it…" : "Use for visitors"}</button>
                )}
                <button type="button" disabled={!!busy || !k.model} onClick={() => test(k)} className={`${QUIET} inline-flex items-center gap-1.5`}>{mine("test") ? <Loader2 className="w-4 h-4 animate-spin" /> : <FlaskConical className="w-4 h-4" />} Test</button>
                <button type="button" disabled={!!busy} onClick={() => rename(k)} className={QUIET}>Rename</button>
                <button type="button" disabled={!!busy} onClick={() => { setNote({}); setRenewing({ id: k.id, key: "" }); }} className={QUIET}>New key</button>
                <button type="button" disabled={!!busy} onClick={() => remove(k)} className="rounded-lg border border-red-500/40 px-3 py-1.5 text-[13px] font-medium text-red-400 hover:bg-red-500/10 disabled:opacity-40">Delete</button>
              </div>
            )}
          </div>
        );
      })}

      {keys.length >= MAX_KEYS ? (
        <p className="text-[13px] text-slate-400">A website can have up to {MAX_KEYS} keys. Delete one to add another.</p>
      ) : !formOpen ? (
        <button type="button" onClick={() => setAdding(true)} className={`${QUIET} inline-flex items-center gap-1.5`}><Plus className="w-4 h-4" /> Add another key</button>
      ) : (
        <form ref={formBox} onSubmit={add} className="rounded-xl border border-slate-700/60 bg-slate-900/70 p-4 grid gap-3">
          <p className="text-[14px] font-semibold text-white">Add a key</p>
          <label className="text-[13px] text-slate-300">AI company
            <select value={form.company} onChange={(e) => { setFormErr(""); setForm((f) => ({ ...f, company: e.target.value })); }} className={INPUT}>
              <option value="" disabled>Pick the company your key is from</option>
              {COMPANY_IDS.map((id) => <option key={id} value={id}>{companyLabel(id)}</option>)}
            </select>
          </label>
          {form.company === "other" && (
            <label className="text-[13px] text-slate-300">Web address of its API
              <input value={form.url} onChange={(e) => setForm((f) => ({ ...f, url: e.target.value }))} placeholder="https://api.example.com/v1" autoComplete="off" spellCheck={false} maxLength={300} className={`${INPUT} font-mono`} />
              <span className="mt-1 block text-[12px] text-slate-400">For companies whose chat API works like OpenAI's. Their help pages call this the base URL.</span>
            </label>
          )}
          <div className="text-[13px] text-slate-300">
            <span className="flex flex-wrap items-center justify-between gap-x-3">API key
              {company?.keyPage && <a href={company.keyPage} target="_blank" rel="noopener noreferrer" className={LINK}>Get a key from {company.name} <ExternalLink className="w-3 h-3" /></a>}
            </span>
            <KeyField label="API key" value={form.key} onChange={typeKey} />
          </div>
          <label className="text-[13px] text-slate-300">Name
            <input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} maxLength={MAX_NAME} placeholder="Like Shop chat" autoComplete="off" className={INPUT} />
            <span className="mt-1 block text-[12px] text-slate-400">Shown here in your dashboard, so you know which key is which. Visitors don't see it.</span>
          </label>
          {formErr && <p role="alert" className="text-[13px] text-amber-300 break-words">{formErr}</p>}
          <div className="flex gap-2">
            <button disabled={!!busy || !form.company || !form.key.trim() || (form.company === "other" && !form.url.trim())} className={PRIMARY}>
              {busy === "add" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />} {busy === "add" ? "Checking the key…" : "Add key"}
            </button>
            {!!keys.length && <button type="button" onClick={() => { setAdding(false); setFormErr(""); }} className={QUIET}>Cancel</button>}
          </div>
        </form>
      )}

      <div className="rounded-xl border border-slate-700/60 p-4 text-[12.5px] text-slate-400">
        <p className="flex items-center gap-2 text-[13px] font-medium text-slate-200"><Lock className="w-4 h-4" /> How your keys are kept</p>
        <ul className="mt-2 list-disc pl-5 space-y-1">
          <li>A key is encrypted on our server and only sent to the company it's from. It's never in your website's code, and we never show it again after you add it.</li>
          <li>The company bills you for every answer. Set a spending limit there too, so a busy day can't surprise you.</li>
          <li>What visitors write goes to that company to get the answer. Say on your website that the chat is an AI, and which company it uses.</li>
          <li>One visitor can send 8 messages a minute and 60 a day. The daily count starts again at {resets}.</li>
          <li>For another kind of AI, like pictures or voice, save its key as a secret under Variables.</li>
        </ul>
        {onUseNebulux && ai.using && <button type="button" disabled={!!busy} onClick={onUseNebulux} className={`${QUIET} mt-3`}>Answer with Nebulux AI instead</button>}
      </div>
    </div>
  );
}
