import React, { useEffect, useRef, useState } from "react";
import { WEB_SEARCH_SETTING } from "@/lib/aiStream";
import { createPortal } from "react-dom";
import { X, Search, Settings as Gear, UserCircle, ShieldCheck, Lock, CreditCard, Gauge, Briefcase, Brain, Code, Plug, KeyRound, Monitor, Sun, Moon, Github, Globe, Chrome, Check, ChevronRight, ArrowUpRight } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useAppShell } from "@/components/AppShellContext";
import { readAboutMe, saveAboutMe, ABOUT_MAX } from "@/lib/aboutMe";
import { cleanDisplayName } from "../../cloudflare-lib/username.js";
import { savedToken, forgetToken, connect } from "@/lib/githubClient";
import { showNotice } from "@/lib/dialogs";
import ConnectorsPane from "@/components/ConnectorsPane";
import SharedChats from "@/components/settings/SharedChats";
import SecurityTab from "@/components/settings/SecurityTab";
import { Btn, H, Row, Segmented, Select, Toggle } from "@/components/settings/parts";
import { LANGUAGES, readLanguage, saveLanguage, readMotion, saveMotion, readNotify, saveNotify } from "@/lib/prefs";
import UsageLimits from "@/components/chat/UsageLimits";

// The Settings window, laid out like Claude's: a search box and grouped sections on the left,
// the section on the right. Only things Nebulux really has (and that are free) are listed.
// The bigger account jobs (two-step sign-in, deleting the account, published sites and games,
// subscription and team) open in a small window of their own (components/Profile.jsx).
const GROUPS = [
  ["Settings", [
    ["general", "General", Gear],
    ["account", "Account", UserCircle],
    ["security", "Security", Lock],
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

// What each page has on it, so the search box finds "password" or "delete" and not just the names on the left.
const FIND = {
  general: "theme light dark appearance font motion animation language reply notifications",
  account: "username name email delete account password",
  security: "password two-step sign-in verification code sign out log out devices shared computer download my data export safety",
  privacy: "shared chats sharing links published websites games privacy policy terms of service monitor admin team can see rights",
  billing: "plan upgrade subscription team seats members invoices cancel payment purchases",
  usage: "limits tokens 5-hour weekly api key credits",
  capabilities: "web search intro animation suggested follow-ups",
  memory: "about you what nebulux knows",
  code: "session cloud local github",
  connectors: "apps gmail google calendar drive slack notion spotify whatsapp github chrome extension browser",
  api: "keys developer platform",
};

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
    setQ("");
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

  // On phones the tabs are one row you swipe: keep the one you're on in view.
  const tabRow = useRef(null);
  useEffect(() => {
    tabRow.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [tab, open]);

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
      const c = cleanDisplayName(name); // the same rules as when they first picked it
      if (c.error) return showNotice(c.error);
      try {
        await base44.auth.updateMe({ full_name: c.name, name_set: true });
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
        <label htmlFor="nx-username" className="block text-[13.5px] text-[var(--cl-muted)] mt-4 mb-1">Username</label>
        <div className="flex gap-2">
          <input id="nx-username" value={name} onChange={(e) => setName(e.target.value)} className="flex-1 rounded-lg bg-[var(--cl-bg)] border border-[var(--cl-border)] focus:border-[var(--cl-focus)] px-3 py-2 outline-none text-[var(--cl-text)] text-[14.5px]" />
          <button onClick={saveProfile} disabled={sameName} className="rounded-lg bg-[var(--cl-text)] text-[var(--cl-bg)] px-4 text-[13.5px] font-medium disabled:opacity-50 disabled:cursor-not-allowed">Save</button>
        </div>
        <p className="mt-1.5 text-[13px] text-[var(--cl-muted)]">Other people can see it in games, on leaderboards and next to your comments. Don't use your full real name.</p>
        <Row title="Email" sub={currentUser?.email} />
        <Row title="Password and sign-in" sub="Your password, two-step sign-in, and signing out on other devices."><Btn onClick={() => setTab("security")}>Open Security</Btn></Row>
        <Row title="Delete account" sub="Removes your account, your chats and everything you published."><Btn danger onClick={() => openProfile("delete", tab)}>Delete account</Btn></Row>
      </>
    ),
    security: <SecurityTab user={currentUser} onTwoStep={() => openProfile("twostep", tab)} />,
    privacy: (
      <>
        <H first>Privacy</H>
        <p className="text-[14px] text-[var(--cl-muted)]">
          Nebulux never sells your data, and we don't use your chats to train AI models. To write answers, what you type goes to Google Gemini (or Cloudflare's AI when Gemini is busy). On the plan we use, Google may use it to
          improve its products, so don't put passwords or other secrets in a chat. What's in the apps you connect goes only to Cloudflare's AI, which doesn't learn from it.
        </p>
        <SharedChats />
        <Row title="Published websites" sub="Take sites down or delete them."><Btn onClick={() => openProfile("sites", tab)}>Manage <ChevronRight className="inline w-3.5 h-3.5" /></Btn></Row>
        <Row title="Published games" sub="Take games down or delete them."><Btn onClick={() => openProfile("games", tab)}>Manage <ChevronRight className="inline w-3.5 h-3.5" /></Btn></Row>
        <Row title="Monitor, our admin page" sub="Our team can see your account, your plan, how much you use the AI, and the websites and games you publish. Never your chats or messages."><Btn onClick={() => window.open("/privacy#team", "_blank", "noopener")}>What it shows <ArrowUpRight className="inline w-3.5 h-3.5" /></Btn></Row>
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
            <p className="text-[13px] text-[var(--cl-muted)]">{credits.planEndsAt ? `Ends ${new Date(credits.planEndsAt).toLocaleDateString()}` : paidPlan ? "Active" : plan ? "Pro adds Nebulux Code and all 4 AIs." : "\u00a0"}</p>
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
            <p className="text-[14px] text-[var(--cl-muted)]">Your prepaid API balance pays for API keys, the Playground and AI on your websites. Your plan's limits are never used for those.</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {[["nebulux-ai", "Nebulux AI"], ["galaxy", "Galaxy"], ["space", "Space"], ["nebula", "Nebula"]].map(([id, n]) => (
                <div key={id} className="rounded-xl border border-[var(--cl-border)] p-3">
                  <p className="text-[12.5px] text-[var(--cl-muted)]">{n}</p>
                  <p className="text-[20px] font-semibold text-[var(--cl-text)]">{(api.balanceTexts || {})[id] || "$0.00"}</p>
                </div>
              ))}
            </div>
            <button onClick={() => window.open("/api", "_blank", "noopener")} className="mt-3 rounded-lg bg-[var(--cl-text)] text-[var(--cl-bg)] px-4 py-2 text-[13.5px] font-medium">Add funds <ArrowUpRight className="inline w-4 h-4" /></button>
            <Row title="Use API key credits" sub={api.useApi ? "On: your API keys work, Nebulux AI can answer on your websites, and every request is charged to your API balance." : "Off: your API keys don't work, and Nebulux AI doesn't answer on your websites, until you turn this on. Your own AI keys on a website don't need it."}>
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
            {gh ? <Btn onClick={() => { forgetToken(); setGh(""); setGhUser(""); }}>Disconnect</Btn> : <Btn onClick={go(shell.goCode)}>Connect</Btn>}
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

  // The pages the search box leaves on the left: by name, or by what's on them (FIND). Enter opens the first one.
  const ql = q.trim().toLowerCase();
  const found = GROUPS.map(([group, items]) => [group, items.filter(([k, l]) => !ql || `${l} ${FIND[k] || ""}`.toLowerCase().includes(ql))]).filter(([, items]) => items.length);
  return createPortal(
    <div className="fixed inset-0 z-[80] bg-black/60 flex items-center justify-center p-0 sm:p-6" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Settings" onClick={(e) => e.stopPropagation()} className="w-full max-w-6xl h-full sm:h-[min(860px,calc(100dvh-3rem))] sm:rounded-2xl bg-[var(--cl-bg)] border border-[var(--cl-border)] shadow-2xl flex flex-col sm:flex-row overflow-hidden">
        <nav ref={tabRow} className="max-sm:[scrollbar-width:none] max-sm:[&::-webkit-scrollbar]:hidden sm:w-60 shrink-0 border-b sm:border-b-0 sm:border-r border-[var(--cl-border)] p-2 pr-12 sm:p-3 flex flex-row sm:flex-col overflow-x-auto sm:overflow-x-hidden sm:overflow-y-auto">
          <div className="hidden sm:flex items-center gap-2 rounded-lg border border-[var(--cl-border)] bg-[var(--cl-card)] px-3 py-2 mb-3">
            <Search className="w-4 h-4 shrink-0 text-[var(--cl-muted)]" />
            <input aria-label="Search settings" type="search" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && found.length && setTab(found[0][1][0][0])} placeholder="Search" className="flex-1 min-w-0 bg-transparent outline-none text-[14.5px] text-[var(--cl-text)] placeholder:text-[var(--cl-faint)]" />
          </div>
          {!found.length && <p className="hidden px-2.5 py-1.5 text-[14px] text-[var(--cl-muted)] sm:block">No results</p>}
          {found.map(([group, shown]) => {
            return (
              <div key={group} className="flex sm:block shrink-0 sm:mb-3">
                <p className="hidden sm:block px-2.5 py-1.5 text-[13px] text-[var(--cl-faint)]">{group}</p>
                {shown.map(([k, l, Icon]) => (
                  <button key={k} onClick={() => setTab(k)} aria-current={tab === k ? "page" : undefined} className={`shrink-0 sm:w-full flex items-center gap-2 sm:gap-3 rounded-lg px-3 sm:px-2.5 py-2 text-[14px] sm:text-[15px] text-left whitespace-nowrap ${tab === k ? "bg-[var(--cl-hover)] text-[var(--cl-text)]" : "text-[var(--cl-muted)] hover:bg-[color-mix(in_srgb,var(--cl-hover)_60%,transparent)] hover:text-[var(--cl-text)]"}`}>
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
          <div className="max-w-3xl">
            {found.length ? body : (
              <div role="status">
                <H first>No results for "{q.trim()}"</H>
                <p className="text-[14px] text-[var(--cl-muted)] mb-4">No setting matches that. Try another word, like "password", "theme" or "delete".</p>
                <Btn onClick={() => setQ("")}>Clear the search</Btn>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
