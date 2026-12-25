import React, { useEffect, useState } from "react";
import { WEB_SEARCH_SETTING } from "@/lib/aiStream";
import { createPortal } from "react-dom";
import { X, Search, Settings as Gear, UserCircle, ShieldCheck, CreditCard, Gauge, Briefcase, Brain, Code, Plug, KeyRound, Monitor, Sun, Moon, Github, Globe, Chrome, Check, ChevronRight, ArrowUpRight } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useAppShell } from "@/components/AppShellContext";
import { readAboutMe, saveAboutMe, ABOUT_MAX } from "@/lib/aboutMe";
import { savedToken, forgetToken, connect } from "@/lib/githubClient";
import { showNotice } from "@/lib/dialogs";
import ConnectorsPane from "@/components/ConnectorsPane";
import { LANGUAGES, readLanguage, saveLanguage, readMotion, saveMotion, readNotify, saveNotify } from "@/lib/prefs";
import UsageLimits from "@/components/chat/UsageLimits";

// The Settings window, laid out like Claude's: a search box and grouped sections on the left,
// the section on the right. Only things Nebulux really has (and that are free) are listed.
// The bigger account jobs (password, two-step, deleting the account, published sites and
// games, referrals) open the older account window, which has them all.
const GROUPS = [
  ["Settings", [
    ["general", "General", Gear],
    ["account", "Account", UserCircle],
    ["privacy", "Privacy", ShieldCheck],
    ["billing", "Billing", CreditCard],
    ["usage", "Usage", Gauge],
    ["capabilities", "Capabilities", Briefcase],
    ["memory", "Memory", Brain],
    ["code", "Nebulux Code", Code],
  ]],
  ["Customize", [["connectors", "Connectors", Plug]]],
  ["Platform", [["api", "API keys", KeyRound]]],
];
export const SETTINGS_TABS = GROUPS.flatMap(([, items]) => items.map(([k]) => k));
const PLAN_NAMES = { free: "Free", pro: "Pro", team: "Team", enterprise: "Enterprise", secret: "Secret" };
const FONTS = [["default", "Nebulux Serif"], ["system", "System"], ["mono", "Mono"]];
const lsGet = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch { /* fine */ } };

const Row = ({ title, sub, children }) => (
  <div className="flex items-center justify-between gap-4 py-4 border-b border-[color-mix(in_srgb,var(--cl-border)_70%,transparent)]">
    <div className="min-w-0">
      <p className="text-[15px] text-[var(--cl-text)]">{title}</p>
      {sub && <p className="text-[13.5px] text-[var(--cl-muted)] mt-0.5">{sub}</p>}
    </div>
    <div className="shrink-0">{children}</div>
  </div>
);
const H = ({ children, first }) => <h2 className={`text-[17px] font-semibold text-[var(--cl-text)] ${first ? "" : "mt-10"} mb-1`}>{children}</h2>;
const Btn = ({ children, onClick, danger, disabled }) => (
  <button onClick={onClick} disabled={disabled} className={`rounded-lg border px-3 py-1.5 text-[13.5px] disabled:opacity-50 disabled:pointer-events-none ${danger ? "border-red-500/40 text-red-400 hover:bg-red-500/10" : "border-[var(--cl-border)] text-[var(--cl-text)] hover:bg-[var(--cl-hover)]"}`}>{children}</button>
);
const Toggle = ({ on, onChange, label }) => (
  <button role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} className={`tap-area w-11 h-6 rounded-full relative transition-colors ${on ? "bg-blue-500" : "bg-[var(--cl-hover)]"}`}>
    <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white transition-all ${on ? "left-[22px]" : "left-0.5"}`} />
  </button>
);
const Segmented = ({ value, onChange, options }) => (
  <div className="flex rounded-lg bg-[color-mix(in_srgb,var(--cl-hover)_60%,transparent)] p-0.5">
    {options.map(([k, l]) => (
      <button key={k} onClick={() => onChange(k)} aria-label={typeof l === "string" ? l : k} className={`px-3 py-1 [@media(pointer:coarse)]:py-2 rounded-md text-[14px] ${value === k ? "bg-[var(--cl-card)] text-[var(--cl-text)] shadow" : "text-[var(--cl-muted)]"}`}>{l}</button>
    ))}
  </div>
);
const Select = ({ value, onChange, options, label }) => (
  <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className="bg-transparent text-[14.5px] text-[var(--cl-text)] outline-none cursor-pointer text-right py-2.5 -my-2.5 pl-2">
    {options.map(([k, l]) => <option key={k} value={k} className="bg-[var(--cl-card)]">{l}</option>)}
  </select>
);


export default function ClaudeSettings({ open, initialTab = "general", onClose }) {
  const shell = useAppShell();
  const { currentUser, credits = {}, planShown, lightMode, toggleLight, openProfile, goPlans } = shell;
  const [tab, setTab] = useState(initialTab);
  const [q, setQ] = useState("");
  const [name, setName] = useState("");
  const [about, setAbout] = useState("");
  const [aboutKept, setAboutKept] = useState(""); // what's saved now
  const [theme, setTheme] = useState(() => lsGet("nx-theme-mode", lightMode ? "light" : "dark"));
  const [font, setFont] = useState(() => lsGet("nx-chat-font", "default"));
  const [motion, setMotion] = useState(readMotion);
  const [lang, setLang] = useState(readLanguage);
  const [notify, setNotify] = useState(readNotify);
  const [web, setWeb] = useState(() => lsGet("nx-web", "on") === "on");
  const [followUps, setFollowUps] = useState(() => lsGet("nx-followups", "on") === "on");
  const [splash, setSplash] = useState(() => lsGet("nx-splash", "on") === "on");
  const [codeSession, setCodeSession] = useState(() => lsGet("nx-code-session", "cloud"));
  const [gh, setGh] = useState(savedToken);
  // Usage: plan credits (chatting) vs. API key credits (the prepaid balance API keys and website AI use)
  const [usageView, setUsageView] = useState("plan");
  const [api, setApi] = useState(null);
  const [apiErr, setApiErr] = useState("");
  const loadApi = () => base44.functions.invoke("api-billing", { action: "status" }).then((r) => setApi(r.data)).catch(() => setApi({ error: true }));
  const setUseApi = async (on) => {
    setApiErr("");
    try { setApi((await base44.functions.invoke("api-billing", { action: "set-mode", useApi: on })).data); }
    catch (e) { setApiErr(e?.response?.data?.error || "Couldn't change that. Please try again."); }
  };
  const [ghUser, setGhUser] = useState("");

  useEffect(() => {
    if (!open) return;
    setTab(SETTINGS_TABS.includes(initialTab) ? initialTab : "general");
    setName(currentUser?.full_name || "");
    setAbout(readAboutMe(currentUser?.id));
    setAboutKept(readAboutMe(currentUser?.id));
    setGh(savedToken());
  }, [open, initialTab, currentUser]);
  useEffect(() => {
    if (open && tab === "usage" && !api) loadApi();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, tab]);
  useEffect(() => {
    if (gh) connect(gh).then(setGhUser).catch(() => setGhUser(""));
  }, [gh]);
  useEffect(() => {
    if (!open) return;
    const k = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;

  const pickTheme = (t) => {
    setTheme(t);
    lsSet("nx-theme-mode", t);
    const wantLight = t === "system" ? window.matchMedia?.("(prefers-color-scheme: light)").matches : t === "light";
    if (!!wantLight !== !!lightMode) toggleLight();
  };
  const pickFont = (f) => {
    setFont(f);
    lsSet("nx-chat-font", f);
    document.documentElement.dataset.chatFont = f;
  };
  const pickNotify = async (on) => {
    if (on && typeof Notification !== "undefined" && Notification.permission !== "granted") {
      const p = await Notification.requestPermission().catch(() => "denied");
      if (p !== "granted") return showNotice("Your browser blocked notifications. Allow them for this site in the browser's settings, then try again.");
    }
    setNotify(on);
    saveNotify(on);
  };
  const saveProfile = async () => {
    if (name.trim() && name.trim() !== currentUser?.full_name) {
      try {
        await base44.auth.updateMe({ full_name: name.trim() });
      } catch {
        return showNotice("Couldn't save your name. Please try again.");
      }
    }
    showNotice("Saved.");
  };
  const plan = planShown ? PLAN_NAMES[planShown] || "Free" : ""; // "": not known yet
  const paidPlan = !!planShown && planShown !== "free";
  const sameName = !name.trim() || name.trim() === (currentUser?.full_name || "").trim();
  const go = (fn) => () => { onClose(); fn(); };

  const body = {
    general: (
      <>
        <H first>Appearance</H>
        <Row title="Theme">
          <Segmented value={theme} onChange={pickTheme} options={[["system", <Monitor key="s" className="w-4 h-4" />], ["light", <Sun key="l" className="w-4 h-4" />], ["dark", <Moon key="d" className="w-4 h-4" />]]} />
        </Row>
        <Row title="Chat font"><Select label="Chat font" value={font} onChange={pickFont} options={FONTS} /></Row>
        <Row title="Motion" sub="Reduce animation in streaming responses and other interface elements.">
          <Segmented value={motion} onChange={(v) => (setMotion(v), saveMotion(v))} options={[["system", "System"], ["reduced", "Reduced"]]} />
        </Row>
        <H>Language</H>
        <Row title="Reply language" sub="The language Nebulux AI answers in."><Select label="Reply language" value={lang} onChange={(v) => (setLang(v), saveLanguage(v))} options={LANGUAGES.map((l) => [l, l])} /></Row>
        <H>Notifications</H>
        <Row title="Response completions" sub="Get notified when Nebulux AI has finished a response. Useful for long-running tasks.">
          <Toggle on={notify} onChange={pickNotify} label="Response completions" />
        </Row>
      </>
    ),
    account: (
      <>
        <H first>Account</H>
        <label className="block text-[13.5px] text-[var(--cl-muted)] mt-4 mb-1">Full name</label>
        <div className="flex gap-2">
          <input aria-label="Your name" value={name} onChange={(e) => setName(e.target.value)} className="flex-1 rounded-lg bg-[var(--cl-bg)] border border-[var(--cl-border)] focus:border-[var(--cl-focus)] px-3 py-2 outline-none text-[var(--cl-text)] text-[14.5px]" />
          <button onClick={saveProfile} disabled={sameName} className="rounded-lg bg-[var(--cl-text)] text-[var(--cl-bg)] px-4 text-[13.5px] font-medium disabled:opacity-50 disabled:cursor-not-allowed">Save</button>
        </div>
        <Row title="Email" sub={currentUser?.email} />
        <Row title="Password" sub="Get a link to set a new one."><Btn onClick={() => openProfile("security", tab)}>Change</Btn></Row>
        <Row title="Two-step sign-in" sub="A code by email when you sign in."><Btn onClick={() => openProfile("twostep", tab)}>Manage</Btn></Row>
        <Row title="Delete account" sub="Removes your account and everything you published."><Btn danger onClick={() => openProfile("delete", tab)}>Delete account</Btn></Row>
      </>
    ),
    privacy: (
      <>
        <H first>Privacy</H>
        <p className="text-[14px] text-[var(--cl-muted)]">Nebulux never sells your data. Your chats are used to answer you, not to train models.</p>
        <Row title="Published websites" sub="Take sites down or delete them."><Btn onClick={() => openProfile("sites", tab)}>Manage <ChevronRight className="inline w-3.5 h-3.5" /></Btn></Row>
        <Row title="Published games"><Btn onClick={() => openProfile("games", tab)}>Manage <ChevronRight className="inline w-3.5 h-3.5" /></Btn></Row>
        <Row title="Privacy Policy"><Btn onClick={() => window.open("/privacy", "_blank", "noopener")}>Read <ArrowUpRight className="inline w-3.5 h-3.5" /></Btn></Row>
        <Row title="Terms of Service"><Btn onClick={() => window.open("/terms", "_blank", "noopener")}>Read <ArrowUpRight className="inline w-3.5 h-3.5" /></Btn></Row>
      </>
    ),
    billing: (
      <>
        <H first>Billing</H>
        <div className="mt-3 rounded-xl border border-[var(--cl-border)] p-4 flex items-center gap-4">
          <div className="flex-1">
            <p className="text-[16px] font-medium text-[var(--cl-text)]">{plan ? `${plan} plan` : "Loading your plan..."}</p>
            <p className="text-[13px] text-[var(--cl-muted)]">{credits.planEndsAt ? `Ends ${new Date(credits.planEndsAt).toLocaleDateString()}` : paidPlan ? "Active" : plan ? "Upgrade for Nebulux Code and higher usage limits." : "\u00a0"}</p>
          </div>
          <button onClick={go(goPlans)} className="rounded-lg bg-[var(--cl-text)] text-[var(--cl-bg)] px-4 py-2 text-[13.5px] font-medium">{!plan ? "See plans" : paidPlan ? "Change plan" : "Upgrade"}</button>
        </div>
        <Row title="Subscription and team" sub="Seats, team members and your plan's details."><Btn onClick={() => openProfile("subscription", tab)}>Manage</Btn></Row>
        <Row title="Invoices and cancelling" sub="Questions about a payment, or cancel."><Btn onClick={() => window.open("/contact?topic=billing", "_blank", "noopener")}>Contact us</Btn></Row>
      </>
    ),
    usage: (
      <>
        <H first>Usage</H>
        <div className="mt-2 mb-4"><Segmented value={usageView} onChange={setUsageView} options={[["plan", "Plan usage limits"], ["api", "API key credits"]]} /></div>
        {usageView === "plan" ? (
          <>
            <p className="text-[14px] text-[var(--cl-muted)]">{plan} plan</p>
            <UsageLimits />
          </>
        ) : !api ? (
          <p className="text-[14px] text-[var(--cl-muted)]">Loading…</p>
        ) : (
          <>
            <p className="text-[14px] text-[var(--cl-muted)]">Your prepaid API balance pays for API keys, the Playground and AI on your websites. Plan credits are never used for those.</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {[["nebulux-ai", "Nebulux AI"], ["galaxy", "Galaxy"], ["space", "Space"], ["nebula", "Nebula"]].map(([id, n]) => (
                <div key={id} className="rounded-xl border border-[var(--cl-border)] p-3">
                  <p className="text-[12.5px] text-[var(--cl-muted)]">{n}</p>
                  <p className="text-[20px] font-semibold text-[var(--cl-text)]">{(api.balanceTexts || {})[id] || "$0.00"}</p>
                </div>
              ))}
            </div>
            <button onClick={() => window.open("/api", "_blank", "noopener")} className="mt-3 rounded-lg bg-[var(--cl-text)] text-[var(--cl-bg)] px-4 py-2 text-[13.5px] font-medium">Add funds <ArrowUpRight className="inline w-4 h-4" /></button>
            <Row title="Use API key credits" sub={api.useApi ? "On: your API keys and website AI work, and every request is charged to your API balance." : "Off: your API keys and website AI don't work until you turn this on."}>
              <Toggle on={!!api.useApi} onChange={setUseApi} label="Use API key credits" />
            </Row>
            {!api.agreed && <p className="mt-2 text-[13px] text-amber-400">Agree to API billing on the Nebulux Platform first, then turn this on.</p>}
            {apiErr && <p className="mt-2 text-[13px] text-amber-400">{apiErr}</p>}
          </>
        )}
      </>
    ),
    capabilities: (
      <>
        <H first>Capabilities</H>
        {WEB_SEARCH_SETTING && (
          <Row title="Web search" sub="Let Nebulux AI look things up on the web when a question needs fresh facts.">
            <Toggle on={web} onChange={(v) => (setWeb(v), lsSet("nx-web", v ? "on" : "off"))} label="Web search" />
          </Row>
        )}
        <Row title="Intro animation" sub="Play the Nebulux AI intro when you sign in or open the site. Tap anywhere to skip it.">
          <Toggle on={splash} onChange={(v) => (setSplash(v), lsSet("nx-splash", v ? "on" : "off"))} label="Intro animation" />
        </Row>
        <Row title="Suggested follow-ups" sub="Show quick follow-up questions under replies.">
          <Toggle on={followUps} onChange={(v) => (setFollowUps(v), lsSet("nx-followups", v ? "on" : "off"))} label="Suggested follow-ups" />
        </Row>
      </>
    ),
    memory: (
      <>
        <H first>Memory</H>
        <p className="text-[14px] text-[var(--cl-muted)] mb-3">What Nebulux AI should know about you. It's sent with your messages so answers fit you, and kept only in this browser.</p>
        <textarea aria-label="About you" value={about} onChange={(e) => setAbout(e.target.value.slice(0, ABOUT_MAX))} rows={6} placeholder="e.g. I'm in 8th grade, I like games, keep answers short." className="w-full rounded-lg bg-[var(--cl-bg)] border border-[var(--cl-border)] focus:border-[var(--cl-focus)] px-3 py-2 outline-none text-[var(--cl-text)] text-[14.5px] resize-none" />
        <div className="flex justify-between items-center mt-2">
          <span className="text-[12.5px] text-[var(--cl-faint)]">{about.length}/{ABOUT_MAX}</span>
          <div className="flex gap-2">
            <Btn disabled={!about && !aboutKept} onClick={() => { setAbout(""); setAboutKept(saveAboutMe(currentUser?.id, "")); }}>Clear</Btn>
            <button disabled={about.trim() === aboutKept} onClick={() => { setAboutKept(saveAboutMe(currentUser?.id, about)); showNotice("Saved."); }} className="rounded-lg bg-[var(--cl-text)] text-[var(--cl-bg)] px-4 py-1.5 text-[13.5px] font-medium disabled:opacity-50 disabled:cursor-not-allowed">Save</button>
          </div>
        </div>
      </>
    ),
    code: (
      <>
        <H first>Nebulux Code</H>
        <Row title="Default session" sub="Cloud keeps working if you close the tab or go offline.">
          <Segmented value={codeSession} onChange={(v) => (setCodeSession(v), lsSet("nx-code-session", v))} options={[["local", "Local"], ["cloud", "Cloud"]]} />
        </Row>
        <Row title="Open Nebulux Code" sub={shell.codeAllowed ? `Included in your ${plan} plan.` : shell.codeAllowed === false ? "Needs Pro or higher." : ""}><Btn onClick={go(shell.goCode)}>Open</Btn></Row>
      </>
    ),
    connectors: (
      <ConnectorsPane>
        <p className="mt-6 mb-2 text-[12.5px] uppercase tracking-wide text-[var(--cl-muted)]">Built in</p>
        <div className="rounded-xl border border-[var(--cl-border)] divide-y divide-[var(--cl-border)]">
          <div className="flex items-center gap-3 p-4">
            <Github className="w-6 h-6 text-[var(--cl-text)]" />
            <div className="flex-1 min-w-0">
              <p className="text-[15px] text-[var(--cl-text)]">GitHub for Nebulux Code</p>
              <p className="text-[13px] text-[var(--cl-muted)]">{gh ? `Connected${ghUser ? ` as ${ghUser}` : ""}` : "Only in Nebulux Code (Pro and up): open and save code in your repositories."}</p>
            </div>
            {gh ? <Btn onClick={() => { forgetToken(); setGh(""); setGhUser(""); }}>Disconnect</Btn> : <Btn onClick={go(shell.goCode)}>Connect in Nebulux Code</Btn>}
          </div>
          <div className="flex items-center gap-3 p-4">
            <Globe className="w-6 h-6 text-[var(--cl-text)]" />
            <div className="flex-1 min-w-0">
              <p className="text-[15px] text-[var(--cl-text)]">Nebulux Browser</p>
              <p className="text-[13px] text-[var(--cl-muted)]">Web pages in tabs beside your chats, with Nebulux Search, on every plan. In Nebulux Code (Pro and up) the AI can also use it for you.</p>
            </div>
            <span className="flex items-center gap-1 text-[13px] text-emerald-400"><Check className="w-4 h-4" /> On</span>
          </div>
          <div className="flex items-center gap-3 p-4">
            <Chrome className="w-6 h-6 text-[var(--cl-text)]" />
            <div className="flex-1 min-w-0">
              <p className="text-[15px] text-[var(--cl-text)]">Nebulux in Chrome</p>
              <p className="text-[13px] text-[var(--cl-muted)]">Only in Nebulux Code (Pro and up), on computers: the AI opens websites in your own browser, clicks and types. It asks you about each website.</p>
            </div>
            <Btn onClick={() => { try { sessionStorage.setItem("nx-get-chrome", "1"); } catch { /* fine */ } go(shell.goCode)(); }}>Set up</Btn>
          </div>
        </div>
      </ConnectorsPane>
    ),
    api: (
      <>
        <H first>API keys</H>
        <p className="text-[14px] text-[var(--cl-muted)]">Use Nebulux AI from your own apps and code. Make and manage keys, try the API and read the docs on the Nebulux Platform.</p>
        <div className="mt-4"><button onClick={() => window.open("/api", "_blank", "noopener")} className="rounded-lg bg-[var(--cl-text)] text-[var(--cl-bg)] px-4 py-2 text-[13.5px] font-medium">Open Nebulux Platform <ArrowUpRight className="inline w-4 h-4" /></button></div>
      </>
    ),
  }[tab];

  const ql = q.trim().toLowerCase();
  return createPortal(
    <div className="fixed inset-0 z-[80] bg-black/60 flex items-center justify-center p-0 sm:p-6" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Settings" onClick={(e) => e.stopPropagation()} className="w-full max-w-6xl h-full sm:h-[min(860px,calc(100dvh-3rem))] sm:rounded-2xl bg-[var(--cl-bg)] border border-[var(--cl-border)] shadow-2xl flex flex-col sm:flex-row overflow-hidden">
        <nav className="sm:w-60 shrink-0 border-b sm:border-b-0 sm:border-r border-[var(--cl-border)] p-2 pr-12 sm:p-3 flex flex-row sm:flex-col overflow-x-auto sm:overflow-x-visible sm:overflow-y-auto">
          <div className="hidden sm:flex items-center gap-2 rounded-lg border border-[var(--cl-border)] bg-[var(--cl-card)] px-3 py-2 mb-3">
            <Search className="w-4 h-4 text-[var(--cl-muted)]" />
            <input aria-label="Search settings" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" className="flex-1 bg-transparent outline-none text-[14.5px] text-[var(--cl-text)] placeholder:text-[var(--cl-faint)]" />
          </div>
          {GROUPS.map(([group, items]) => {
            const shown = items.filter(([, l]) => !ql || l.toLowerCase().includes(ql));
            if (!shown.length) return null;
            return (
              <div key={group} className="flex sm:block shrink-0 sm:mb-3">
                <p className="hidden sm:block px-2.5 py-1.5 text-[13px] text-[var(--cl-faint)]">{group}</p>
                {shown.map(([k, l, Icon]) => (
                  <button key={k} onClick={() => setTab(k)} className={`shrink-0 sm:w-full flex items-center gap-2 sm:gap-3 rounded-lg px-3 sm:px-2.5 py-2 text-[14px] sm:text-[15px] text-left whitespace-nowrap ${tab === k ? "bg-[var(--cl-hover)] text-[var(--cl-text)]" : "text-[var(--cl-muted)] hover:bg-[color-mix(in_srgb,var(--cl-hover)_60%,transparent)] hover:text-[var(--cl-text)]"}`}>
                    <Icon className="w-[18px] h-[18px]" />
                    <span className="flex-1">{l}</span>
                  </button>
                ))}
              </div>
            );
          })}
        </nav>
        <div className="relative flex-1 min-h-0 overflow-y-auto px-5 py-6 sm:px-10 sm:py-12">
          <button onClick={onClose} aria-label="Close settings" className="absolute top-3 right-3 p-1.5 rounded-lg text-[var(--cl-muted)] hover:bg-[var(--cl-hover)] hover:text-[var(--cl-text)]">
            <X className="w-5 h-5" />
          </button>
          <div className="max-w-3xl">{body}</div>
        </div>
      </div>
    </div>,
    document.body
  );
}
