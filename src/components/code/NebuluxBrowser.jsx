import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, RotateCw, Home, Plus, X, Search, Loader2, Lock, ExternalLink, Globe } from "lucide-react";
import { base44 } from "@/api/base44Client";
import BlackholeIcon from "@/components/BlackholeIcon";
import { askConfirm } from "@/lib/dialogs";
import pageScript from "../../../nebulux-in-chrome/page.js?raw";

// Nebulux Browser: Nebulux Code's own browser. Tabs, back/forward, reload, an address bar that
// searches or opens an address, and a start page. Pages come through the server
// (functions/.../web-browse.js) with their own look but none of their scripts, and are shown in a
// locked-down frame; a small script here catches link clicks and GET forms and sends them back to
// the browser, so browsing stays inside it. The AI is told what's on screen (current()).
const LINK_SCRIPT = `<script>(function(){
document.addEventListener("click",function(e){var a=e.target.closest&&e.target.closest("a[href]");if(!a)return;var raw=a.getAttribute("href")||"";if(raw.charAt(0)==="#")return;e.preventDefault();parent.postMessage({nxb:"go",url:a.href},"*")},true);
document.addEventListener("submit",function(e){var f=e.target;e.preventDefault();if((f.getAttribute("method")||"get").toLowerCase()!=="get")return;try{var u=new URL(f.getAttribute("action")||document.baseURI,document.baseURI);new FormData(f).forEach(function(v,k){if(typeof v==="string")u.searchParams.set(k,v)});parent.postMessage({nxb:"go",url:u.href},"*")}catch(_){}},true);
})();<\/script>`;
// Only in Nebulux Code (the `control` prop; Pro and above): lets the AI look at and use the page in the frame. It's the
// same script Nebulux in Chrome uses in real web pages (nebulux-in-chrome/page.js).
const CONTROL_SCRIPT = `<script>${pageScript}
addEventListener("message",function(e){var d=e.data;if(e.source!==parent||!d||d.nxb!=="do")return;var r;try{r=d.look?__nebuluxPage.look(d.look):__nebuluxPage.act(d.act,d.sure)}catch(x){r={error:"The page didn't answer."}}parent.postMessage({nxb:"did",id:d.id,r:r},"*")});<\/script>`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let nextId = 1;
const newTab = () => ({ id: nextId++, history: [{ type: "home" }], idx: 0 });
const looksLikeUrl = (v) => /^https?:\/\//i.test(v) || /^[\w-]+(\.[\w-]+)+(:\d+)?(\/\S*)?$/.test(v);
const titleOf = (e) => (e.type === "home" ? "New tab" : e.type === "search" ? e.q : e.title || e.url);
const addressOf = (e) => (e.type === "home" ? "" : e.type === "search" ? e.q : e.url);

const NebuluxBrowser = forwardRef(function NebuluxBrowser({ control = false }, ref) {
  const [tabs, setTabs] = useState(() => [newTab()]);
  const [active, setActive] = useState(() => tabs[0]?.id);
  const [address, setAddress] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const frameRef = useRef(null);
  const tab = tabs.find((t) => t.id === active) || tabs[0];
  const entry = tab.history[tab.idx];
  // what's on screen and whether it's still loading, for the AI's steps (they run between renders)
  const entryRef = useRef(entry);
  entryRef.current = entry;
  const busyRef = useRef(false);
  const errRef = useRef("");
  const answers = useRef(new Map());

  useEffect(() => setAddress(addressOf(entry)), [active, tab.idx, entry]);

  const updateTab = (fn) => setTabs((ts) => ts.map((t) => (t.id === tab.id ? fn(t) : t)));
  const push = (e) => updateTab((t) => ({ ...t, history: [...t.history.slice(0, t.idx + 1), e], idx: t.idx + 1 }));

  const load = async (kind, value) => {
    setBusy(true);
    busyRef.current = true;
    setErr("");
    errRef.current = "";
    try {
      if (kind === "search") {
        const r = await base44.functions.invoke("web-browse", { action: "search", q: value });
        const e = { type: "search", q: value, results: r.data?.results || [], credit: r.data?.credit || "" };
        return e;
      }
      const r = await base44.functions.invoke("web-browse", { action: "open", url: value, view: true });
      return { type: "page", url: r.data?.url || value, title: r.data?.title || "", text: r.data?.text || "", html: r.data?.html || "" };
    } catch (ex) {
      errRef.current = ex?.response?.data?.error || "That page couldn't be opened.";
      setErr(errRef.current);
      return null;
    } finally {
      setBusy(false);
      busyRef.current = false;
    }
  };
  const go = async (raw) => {
    const v = String(raw || "").trim();
    if (!v) return;
    const e = looksLikeUrl(v) ? await load("open", /^https?:/i.test(v) ? v : `https://${v}`) : await load("search", v);
    if (e) push(e);
    return e;
  };
  const reload = async () => {
    if (entry.type === "home") return;
    const e = entry.type === "search" ? await load("search", entry.q) : await load("open", entry.url);
    if (e) updateTab((t) => ({ ...t, history: t.history.map((h, i) => (i === t.idx ? e : h)) }));
  };

  // links and forms inside the page
  useEffect(() => {
    const on = (ev) => {
      if (!frameRef.current || ev.source !== frameRef.current.contentWindow) return;
      if (ev.data?.nxb === "go") go(String(ev.data.url || ""));
      else if (ev.data?.nxb === "did") answers.current.get(ev.data.id)?.(ev.data.r || null);
    };
    window.addEventListener("message", on);
    return () => window.removeEventListener("message", on);
  });

  // ---- the AI using the page (Nebulux Code, src/lib/browserAgent.js) ----
  const inFrame = (ask, ms) =>
    new Promise((done) => {
      const id = crypto.randomUUID();
      const end = (r) => { answers.current.delete(id); clearTimeout(timer); done(r); };
      const timer = setTimeout(() => end(null), ms);
      answers.current.set(id, end);
      frameRef.current?.contentWindow?.postMessage({ nxb: "do", id, ...ask }, "*");
    });
  const lookNow = async (o = {}) => {
    for (let i = 0; i < 80 && busyRef.current; i++) await sleep(250);
    await sleep(60); // let what just arrived show
    const e = entryRef.current;
    if (e.type === "home") return { closed: true };
    if (e.type === "search") {
      const text = e.results.map((r, i) => `${i + 1}. ${r.title}\n${r.url}\n${r.snippet || ""}`).join("\n");
      return { url: "Search results", title: `Results for "${e.q}"`, text, textAt: 0, textOf: text.length, items: e.results.map((r, i) => ({ ref: i + 1, kind: "link", label: r.title })), scroll: { at: 0, of: 0 } };
    }
    if (!e.html) return { url: e.url, title: e.title, text: (e.text || "").slice(o.from || 0, (o.from || 0) + 6000), textAt: o.from || 0, textOf: (e.text || "").length, items: [], scroll: { at: 0, of: 0 } };
    for (let i = 0; i < 8; i++) {
      const r = await inFrame({ look: o }, 900);
      if (r) return { ...r, url: e.url, title: e.title || r.title, ...(e.own ? { own: true } : {}) };
    }
    return { url: e.url, title: e.title, error: "This page can't be read right now." };
  };
  const stepNow = async (s) => {
    const e = entryRef.current;
    const opened = (r, note) => (r ? { ok: true, note } : { error: errRef.current || "That page couldn't be opened." });
    if (s.do === "open") return opened(await go(String(s.url || "")), `Opened ${String(s.url || "").replace(/^https?:\/\//i, "").slice(0, 80)}`);
    if (s.do === "search") { const r = await load("search", String(s.q || "").slice(0, 300)); if (r) push(r); return opened(r, `Searched for "${String(s.q || "").slice(0, 80)}"`); }
    if (s.do === "wait") { await sleep(Math.min(8, Math.max(1, +s.seconds || 2)) * 1000); return { ok: true, note: "Waited" }; }
    if (s.do === "back") { if (tab.idx === 0) return { error: "There's no page to go back to." }; updateTab((t) => ({ ...t, idx: Math.max(0, t.idx - 1) })); return { ok: true, note: "Went back" }; }
    if (s.do === "close") { push({ type: "home" }); return { ok: true, note: "Closed the page" }; }
    if (e.type === "home") return { error: "No page is open. Open one first." };
    if (e.type === "search") {
      const r = s.do === "click" && e.results[+s.ref - 1];
      return r ? opened(await go(r.url), `Opened "${r.title}"`) : { error: "On the results you can only click a result." };
    }
    if (!e.html) return { error: "This page is text only." };
    const look = await lookNow();
    if (look.error) return look;
    let r = await inFrame({ act: s, sure: !!e.own }, 4000);
    if (r?.confirm) {
      const site = (() => { try { return new URL(e.url).hostname; } catch { return "this page"; } })();
      if (!(await askConfirm(`The AI wants to: ${r.confirm}\n\nOn ${site}, in the Nebulux Browser.`, { confirmLabel: "Yes, do it", cancelLabel: "Don't" }))) return { error: `The person said no to this: ${r.confirm}.`, refused: true };
      r = await inFrame({ act: s, sure: true }, 4000);
    }
    await sleep(350);
    for (let i = 0; i < 80 && busyRef.current; i++) await sleep(250);
    if (errRef.current && entryRef.current === e) return { error: errRef.current };
    return r || { error: "The page didn't answer." };
  };

  // The AI uses this: look something up (shown in the current tab), and what's on screen now.
  useImperativeHandle(ref, () => ({
    // A website or game the AI just built: opened in a new tab and run (it's the person's own code,
    // so its scripts run, still in the locked-down frame).
    preview: (html, title) => {
      const t = { id: nextId++, history: [{ type: "page", url: "nebulux://preview", title: title || "Preview", text: "", html: String(html || ""), own: true }], idx: 0 };
      setTabs((ts) => [...ts, t]);
      setActive(t.id);
    },
    search: async (q) => {
      const e = await load("search", q);
      if (e) push(e);
      return e?.results || [];
    },
    current: () => entry,
    look: lookNow,
    step: stepNow,
  }));

  const secure = entry.type === "page" && (entry.own || /^https:/i.test(entry.url));

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[var(--cl-side)]">
      {/* tabs */}
      <div className="flex items-end gap-1 px-2 pt-2 overflow-x-auto">
        {tabs.map((t) => {
          const e = t.history[t.idx];
          return (
            <div
              key={t.id}
              onClick={() => setActive(t.id)}
              className={`group flex items-center gap-1.5 min-w-0 max-w-[180px] rounded-t-lg px-2.5 py-1.5 text-[12.5px] cursor-pointer ${
                t.id === tab.id ? "bg-[var(--cl-card)] text-[var(--cl-text)]" : "text-[var(--cl-faint)] hover:bg-[var(--cl-hover)]"
              }`}
            >
              {e.type === "home" ? <BlackholeIcon className="w-3.5 h-3.5 shrink-0" /> : e.type === "search" ? <Search className="w-3.5 h-3.5 shrink-0" /> : <Globe className="w-3.5 h-3.5 shrink-0" />}
              <span className="truncate">{titleOf(e)}</span>
              {tabs.length > 1 && (
                <button
                  onClick={(ev) => {
                    ev.stopPropagation();
                    setTabs((ts) => {
                      const rest = ts.filter((x) => x.id !== t.id);
                      if (t.id === tab.id) setActive(rest[0].id);
                      return rest;
                    });
                  }}
                  className="ml-auto p-0.5 rounded hover:bg-[var(--cl-hover)]"
                  aria-label="Close tab"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          );
        })}
        <button
          onClick={() => {
            const t = newTab();
            setTabs((ts) => [...ts, t]);
            setActive(t.id);
          }}
          className="p-1.5 mb-0.5 rounded-lg text-[var(--cl-faint)] hover:bg-[var(--cl-hover)] hover:text-[var(--cl-text)]"
          aria-label="New tab"
          title="New tab"
        >
          <Plus className="w-4 h-4" />
        </button>
      </div>

      {/* toolbar */}
      <div className="flex items-center gap-1 px-2 py-1.5 bg-[var(--cl-card)] border-b border-[var(--cl-border)]">
        <button disabled={tab.idx === 0} onClick={() => updateTab((t) => ({ ...t, idx: t.idx - 1 }))} className="p-1.5 rounded-lg text-[var(--cl-muted)] hover:bg-[var(--cl-hover)] disabled:opacity-30" aria-label="Back">
          <ArrowLeft className="w-4 h-4" />
        </button>
        <button disabled={tab.idx >= tab.history.length - 1} onClick={() => updateTab((t) => ({ ...t, idx: t.idx + 1 }))} className="p-1.5 rounded-lg text-[var(--cl-muted)] hover:bg-[var(--cl-hover)] disabled:opacity-30" aria-label="Forward">
          <ArrowRight className="w-4 h-4" />
        </button>
        <button onClick={reload} className="p-1.5 rounded-lg text-[var(--cl-muted)] hover:bg-[var(--cl-hover)]" aria-label="Reload">
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <RotateCw className="w-4 h-4" />}
        </button>
        <button onClick={() => push({ type: "home" })} className="p-1.5 rounded-lg text-[var(--cl-muted)] hover:bg-[var(--cl-hover)]" aria-label="Home">
          <Home className="w-4 h-4" />
        </button>
        <form
          className="flex-1 min-w-0"
          onSubmit={(ev) => {
            ev.preventDefault();
            go(address);
          }}
        >
          <div className="relative">
            {secure ? <Lock className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[var(--cl-faint)]" /> : <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[var(--cl-faint)]" />}
            <input aria-label="Web address"
              value={address}
              onChange={(ev) => setAddress(ev.target.value)}
              onFocus={(ev) => ev.target.select()}
              placeholder="Search with Nebulux or type an address"
              className="w-full rounded-full bg-[var(--cl-bg)] border border-[var(--cl-border)] focus:border-[var(--cl-focus)] pl-8 pr-3 py-1.5 text-[13px] text-[var(--cl-text)] outline-none placeholder:text-[var(--cl-faint)]"
            />
          </div>
        </form>
        {entry.type === "page" && !entry.own && (
          <a href={entry.url} target="_blank" rel="noopener noreferrer" className="p-1.5 rounded-lg text-[var(--cl-muted)] hover:bg-[var(--cl-hover)]" title="Open in a normal tab" aria-label="Open in a normal tab">
            <ExternalLink className="w-4 h-4" />
          </a>
        )}
      </div>
      {err && <p className="px-3 py-1.5 text-[12.5px] text-red-400 bg-[var(--cl-card)]">{err}</p>}

      {/* page */}
      <div className="flex-1 min-h-0 relative bg-[var(--cl-bg)]">
        {entry.type === "home" && (
          <div className="h-full overflow-y-auto flex flex-col items-center justify-center px-6 text-center">
            <BlackholeIcon className="keep-color w-14 h-14" />
            <h2 className="mt-3 font-serif text-[28px] text-[var(--cl-text)]">Nebulux Browser</h2>
            <form
              className="mt-5 w-full max-w-md"
              onSubmit={(ev) => {
                ev.preventDefault();
                go(new FormData(ev.currentTarget).get("q"));
              }}
            >
              <div className="relative">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--cl-faint)]" />
                <input aria-label="Search with Nebulux" name="q" autoFocus placeholder="Search with Nebulux or type an address" className="w-full rounded-full bg-[var(--cl-card)] border border-[var(--cl-border)] focus:border-[var(--cl-focus)] pl-10 pr-4 py-2.5 text-[14px] text-[var(--cl-text)] outline-none placeholder:text-[var(--cl-faint)] shadow-lg" />
              </div>
            </form>
            <p className="mt-4 max-w-sm text-[12px] text-[var(--cl-faint)]">{control ? "Ask for something on a website and the AI can open it here, click and type. This browser isn't signed in to any of your accounts." : "While the browser is open, the AI can read the page you have open here. It can't click, type or change anything on any site."}</p>
          </div>
        )}
        {entry.type === "search" && (
          <div className="h-full overflow-y-auto px-4 py-3">
            <p className="text-[12px] text-[var(--cl-faint)] mb-2">Nebulux Search: results for "{entry.q}"</p>
            {entry.results.length === 0 && <p className="text-[13px] text-[var(--cl-muted)]">Nothing found. Try other words.</p>}
            {entry.results.map((r) => (
              <button key={r.url} onClick={() => go(r.url)} className="block w-full text-left rounded-lg px-2 py-2 hover:bg-[var(--cl-card)]">
                <span className="block text-[12px] text-[var(--cl-faint)] truncate">{r.url}</span>
                <span className="block text-[15px] text-[var(--cl-accent)]">{r.title}</span>
                {r.snippet && <span className="block text-[12.5px] text-[var(--cl-muted)] mt-0.5 line-clamp-2">{r.snippet}</span>}
              </button>
            ))}
            {entry.results.length > 0 && entry.credit && <p className="mt-3 px-2 text-[11.5px] text-[var(--cl-faint)]">{entry.credit}</p>}
          </div>
        )}
        {entry.type === "page" &&
          (entry.html ? (
            <iframe ref={frameRef} key={entry.own ? tab.id + ":" + tab.idx : entry.url} title={entry.title || entry.url} srcDoc={(entry.own ? entry.html : entry.html + LINK_SCRIPT) + (control ? CONTROL_SCRIPT : "")} sandbox="allow-scripts allow-forms" referrerPolicy="no-referrer" style={{ background: "#fff", colorScheme: "light" }} className="w-full h-full border-0" />
          ) : (
            <div className="h-full overflow-y-auto px-4 py-3 whitespace-pre-wrap [overflow-wrap:anywhere] text-[13.5px] text-[var(--cl-muted)]">{entry.text}</div>
          ))}
        {busy && <div className="absolute top-0 left-0 right-0 h-0.5 bg-gradient-to-r from-[var(--cl-accent)] to-[var(--cl-accent2)] animate-pulse" />}
      </div>
    </div>
  );
});

export default NebuluxBrowser;
