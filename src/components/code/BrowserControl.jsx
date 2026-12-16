import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Globe, Chrome, AppWindow, Ban, Check, ChevronDown, Download, X, Loader2, CircleAlert } from "lucide-react";

// Nebulux Code: where the AI may use a browser, the steps it took, and how to add Nebulux in Chrome.

const PLACES = [
  ["chrome", Chrome, "Nebulux in Chrome", "Your own browser, in a window of its own. It can use sites you're signed in to, and asks you about each one."],
  ["panel", AppWindow, "Nebulux Browser", "The panel beside this chat. Not signed in anywhere."],
  ["off", Ban, "Off", "The AI can't use a browser."],
];

// The button by the message box: which browser the AI uses.
export function BrowserPicker({ where, chrome, onPick, onGet }) {
  const [open, setOpen] = useState(null); // where the menu goes, or null
  const box = useRef(null);
  const menu = useRef(null);
  useEffect(() => {
    if (!open) return;
    menu.current?.querySelector('[aria-checked="true"]')?.focus();
    const away = (e) => !box.current?.contains(e.target) && !menu.current?.contains(e.target) && setOpen(null);
    const esc = (e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setOpen(null); box.current?.querySelector("button")?.focus(); } };
    const close = () => setOpen(null);
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc, true);
    window.addEventListener("resize", close);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", esc, true); window.removeEventListener("resize", close); };
  }, [open]);
  const toggle = () => {
    const r = box.current.getBoundingClientRect();
    setOpen((o) => (o ? null : { left: Math.max(8, Math.min(r.left, window.innerWidth - 328)), bottom: window.innerHeight - r.top + 6 }));
  };
  const onKeys = (e) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const all = [...menu.current.querySelectorAll("button")], i = all.indexOf(document.activeElement);
    all[(i + (e.key === "ArrowDown" ? 1 : all.length - 1)) % all.length]?.focus();
  };
  const label = where === "chrome" ? "Chrome" : where === "panel" ? "Browser" : "Browser off";
  return (
    <div ref={box}>
      <button type="button" onClick={toggle} aria-haspopup="menu" aria-expanded={!!open} title="Which browser the AI can use" className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[13px] text-[var(--cl-muted)] hover:bg-[var(--cl-hover)] hover:text-[var(--cl-text)]">
        {where === "chrome" ? <Chrome className="w-4 h-4" /> : <Globe className="w-4 h-4" />}
        {label}
        <ChevronDown className="w-3.5 h-3.5" />
      </button>
      {open && createPortal(
        <div ref={menu} role="menu" aria-label="Which browser the AI can use" onKeyDown={onKeys} style={open} className="fixed z-[110] w-80 max-w-[calc(100vw-16px)] rounded-xl border border-[var(--cl-border)] bg-[var(--cl-card)] shadow-xl p-1 text-left font-sans">
          <p className="px-2.5 pt-1.5 pb-1 text-[12px] text-[var(--cl-faint)]">Let the AI use</p>
          {PLACES.map(([id, Icon, name, sub]) => {
            const missing = id === "chrome" && !chrome;
            return (
              <button
                key={id}
                type="button"
                role="menuitemradio"
                aria-checked={where === id}
                onClick={() => { setOpen(null); if (missing) onGet(); else onPick(id); }}
                className="w-full flex items-start gap-2.5 text-left rounded-lg px-2.5 py-2 outline-none hover:bg-[var(--cl-hover)] focus-visible:bg-[var(--cl-hover)]"
              >
                <Icon className="w-4 h-4 mt-0.5 shrink-0 text-[var(--cl-muted)]" />
                <span className="flex-1 min-w-0">
                  <span className="block text-[13.5px] text-[var(--cl-text)]">{name}</span>
                  <span className="block text-[12px] text-[var(--cl-muted)]">{id === "chrome" && chrome?.off ? "Switched off in its toolbar button. " : ""}{sub}</span>
                </span>
                {missing ? <span className="text-[12.5px] font-medium text-[var(--cl-accent)]">Add</span> : where === id && <Check className="w-4 h-4 mt-0.5 text-[var(--cl-text)]" />}
              </button>
            );
          })}
        </div>,
        document.body
      )}
    </div>
  );
}

// What the AI did in the browser: the last few while it works, all of them (folded) under its answer.
export function BrowserSteps({ did, working = false, note = "" }) {
  const [open, setOpen] = useState(false);
  if (!did?.length && !working) return null;
  const list = working ? did.slice(-5) : did;
  const row = (d, i) => (
    <li key={i} className="flex items-start gap-2 text-[13px] leading-5 text-[var(--cl-muted)] [overflow-wrap:anywhere]">
      {d.ok ? <Check className="w-3.5 h-3.5 mt-[3px] shrink-0 text-emerald-400" /> : <CircleAlert className="w-3.5 h-3.5 mt-[3px] shrink-0 text-amber-400" />}
      {d.text}
    </li>
  );
  if (working)
    return (
      <div className="font-sans rounded-xl border border-[var(--cl-border)] bg-[var(--cl-card)] px-3 py-2.5 mb-3">
        <p className="flex items-center gap-2 text-[13px] text-[var(--cl-text)]"><Loader2 className="w-3.5 h-3.5 animate-spin" /> {note || "Using the browser"}</p>
        {list.length > 0 && <ul className="mt-1.5 space-y-1">{list.map(row)}</ul>}
      </div>
    );
  return (
    <div className="font-sans mb-2">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="inline-flex items-center gap-1.5 text-[13px] text-[var(--cl-muted)] hover:text-[var(--cl-text)]">
        <Globe className="w-3.5 h-3.5" /> Used the browser, {did.length} step{did.length === 1 ? "" : "s"}
        <ChevronDown className={`w-3.5 h-3.5 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && <ul className="mt-1.5 space-y-1 border-l border-[var(--cl-border)] pl-3">{list.map(row)}</ul>}
    </div>
  );
}

// How to add Nebulux in Chrome. It isn't in the Chrome Web Store yet, so it's added by hand.
export function GetChrome({ found, onClose }) {
  const box = useRef(null);
  useEffect(() => {
    const before = document.activeElement;
    box.current?.focus();
    const esc = (e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onClose(); } };
    document.addEventListener("keydown", esc, true);
    return () => { document.removeEventListener("keydown", esc, true); before?.focus?.(); };
  }, [onClose]);
  const steps = [
    "Download the file and unzip it (on Windows: right-click it, then Extract all). Keep the folder somewhere it can stay.",
    "Type chrome://extensions in Chrome's address bar and press Enter, then turn on Developer mode at the top right.",
    "Press Load unpacked and pick the nebulux-in-chrome folder.",
    "Come back here and reload this page.",
  ];
  return createPortal(
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/60" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="nx-chrome-title" className="w-full max-w-lg max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl border border-[var(--cl-border)] bg-[var(--cl-card)] text-[var(--cl-text)] p-5 sm:p-6 shadow-2xl outline-none font-sans">
        <div className="flex items-start gap-3">
          <h2 id="nx-chrome-title" className="flex-1 text-[19px] font-semibold">Nebulux in Chrome</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="p-1.5 -m-1 rounded-lg text-[var(--cl-muted)] hover:bg-[var(--cl-hover)]"><X className="w-4 h-4" /></button>
        </div>
        <p className="mt-1.5 text-[14px] leading-relaxed text-[var(--cl-muted)]">Lets the AI in your Nebulux Code chats open websites, read them, click and type, in a window of its own. For computers with Chrome or Edge.</p>
        {found ? (
          <p className="mt-4 flex items-center gap-2 text-[14px]"><Check className="w-4 h-4 text-emerald-400" /> It's added to this browser.</p>
        ) : (
          <>
            <a href="/nebulux-in-chrome.zip" download className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[var(--cl-text)] text-[var(--cl-bg)] px-4 py-2 text-[14px] font-medium"><Download className="w-4 h-4" /> Download</a>
            <ol className="mt-4 space-y-2.5">
              {steps.map((s, i) => (
                <li key={i} className="flex gap-3 text-[14px] leading-relaxed"><span className="w-6 h-6 shrink-0 rounded-full bg-[var(--cl-hover)] text-[12.5px] flex items-center justify-center">{i + 1}</span><span>{s}</span></li>
              ))}
            </ol>
          </>
        )}
        <ul className="mt-5 pt-4 border-t border-[var(--cl-border)] space-y-1.5 text-[13px] leading-relaxed text-[var(--cl-muted)] list-disc pl-5">
          <li>It asks you before it uses each website. What it sees there is sent to Nebulux AI so it can answer.</li>
          <li>It asks every time before it sends, buys, posts or deletes something.</li>
          <li>It never types passwords, card numbers or codes, and stays off bank and payment sites.</li>
          <li>The AI can make mistakes or be misled by a page, so watch what it does. Stop ends it at once.</li>
        </ul>
      </div>
    </div>,
    document.body
  );
}
