import React from "react";

// The building blocks every page of the Settings window uses (components/ClaudeSettings.jsx).
export const Row = ({ title, sub, children }) => (
  <div className="flex items-center justify-between gap-4 py-4 border-b border-[color-mix(in_srgb,var(--cl-border)_70%,transparent)]">
    <div className="min-w-0">
      <p className="text-[15px] text-[var(--cl-text)]">{title}</p>
      {sub && <p className="text-[13.5px] text-[var(--cl-muted)] mt-0.5 [overflow-wrap:anywhere]">{sub}</p>}
    </div>
    <div className="shrink-0">{children}</div>
  </div>
);
export const H = ({ children, first }) => <h2 className={`text-[17px] font-semibold text-[var(--cl-text)] ${first ? "" : "mt-10"} mb-1`}>{children}</h2>;
export const Btn = ({ children, onClick, danger, disabled, label }) => (
  <button
    onClick={onClick}
    disabled={disabled}
    aria-label={label}
    className={`rounded-lg border px-3 py-1.5 text-[13.5px] disabled:opacity-50 disabled:pointer-events-none ${danger ? "border-red-500/40 text-red-400 hover:bg-red-500/10" : "border-[var(--cl-border)] text-[var(--cl-text)] hover:bg-[var(--cl-hover)]"}`}
  >
    {children}
  </button>
);
export const Toggle = ({ on, onChange, label }) => (
  <button role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} className={`tap-area w-11 h-6 rounded-full relative transition-colors ${on ? "bg-blue-500" : "bg-[var(--cl-hover)]"}`}>
    <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-[#fff] shadow transition-all ${on ? "left-[22px]" : "left-0.5"}`} />
  </button>
);
export const Segmented = ({ value, onChange, options }) => (
  <div className="flex rounded-lg bg-[color-mix(in_srgb,var(--cl-hover)_60%,transparent)] p-0.5">
    {options.map(([k, l]) => (
      <button key={k} onClick={() => onChange(k)} aria-label={typeof l === "string" ? l : k} aria-pressed={value === k} className={`px-3 py-1 [@media(pointer:coarse)]:py-2 rounded-md text-[14px] ${value === k ? "bg-[var(--cl-chip)] text-[var(--cl-text)] shadow" : "text-[var(--cl-muted)]"}`}>{l}</button>
    ))}
  </div>
);
export const Select = ({ value, onChange, options, label }) => (
  <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className="bg-transparent text-[14.5px] text-[var(--cl-text)] outline-none cursor-pointer text-right py-2.5 -my-2.5 pl-2">
    {options.map(([k, l]) => <option key={k} value={k} className="bg-[var(--cl-card)]">{l}</option>)}
  </select>
);
