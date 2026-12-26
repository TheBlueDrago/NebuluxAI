import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useConversations } from "@/hooks/useConversations";
import { useCredits } from "@/hooks/useCredits";
import WelcomeTour from "@/components/WelcomeTour";
import { rememberPage } from "@/lib/startCheckout";
import PlansDialog from "@/components/PlansDialog";
import HelpChat from "@/components/HelpChat";
import TermsGate from "@/components/TermsGate";
import NamePrompt from "@/components/NamePrompt";
import TwoStepGate from "@/components/TwoStepGate";
import { applyThemeClass, readUserTheme, writeUserTheme } from "@/lib/theme";
import { restoreChats } from "@/lib/chatStash";
import { rememberPlan, lastPlan } from "@/lib/planMemory";
import { useAuth } from "@/lib/AuthContext";

import CodeArt from "@/components/chat/CodeArt";

const CODE_PLANS = ["pro", "team", "enterprise", "max", "secret"];

const AppShellContext = createContext(null);

// record-email only matters the first time an account is seen, and for an admin on each new network
// (functions/.../record-email.js), so a device asks once per account (admins on every load): every
// server call counts toward the free plan's daily requests.
const recordEmail = (u) => {
  if (!u?.id) return;
  const key = `bh-seen:${u.id}`;
  try {
    if (u.role !== "admin" && localStorage.getItem(key) === "1") return;
  } catch {
    // Storage blocked: ask the server, as before.
  }
  base44.functions
    .invoke("record-email")
    .then(() => {
      try {
        localStorage.setItem(key, "1");
      } catch {
        // Storage blocked: it asks again next time.
      }
    })
    .catch(() => {});
};

export const useAppShell = () => useContext(AppShellContext);

export function AppShellProvider({ children }) {
  const navigate = useNavigate();
  const location = useLocation();
  useEffect(() => rememberPage(location.pathname + location.search), [location.pathname, location.search]);
  const conv = useConversations();
  const credits = useCredits();
  const [currentUser, setCurrentUser] = useState(null);
  const [lightMode, setLightMode] = useState(() => typeof document !== "undefined" && document.documentElement.classList.contains("light"));
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [authChecked, setAuthChecked] = useState(false);
  // Signed in on this device: cover the app from the very first moment until the two-step code,
  // the user agreement and the name are done, so nothing behind them can be used meanwhile.
  const [hasSaved] = useState(() => {
    try {
      return !!localStorage.getItem("base44_access_token");
    } catch {
      return false;
    }
  });

  useEffect(() => {
    base44.auth
      .me()
      .then((u) => {
        setCurrentUser(u);
        restoreChats(u?.id); // chats this account put aside when it last signed out here
        recordEmail(u);
      })
      .catch(() => setCurrentUser(null))
      .finally(() => setAuthChecked(true));
  }, []);

  const [twoStepOk, setTwoStepOk] = useState(false);
  const twoStepDone = useCallback(() => setTwoStepOk(true), []);
  const [termsOk, setTermsOk] = useState(false);
  const termsDone = useCallback(() => setTermsOk(true), []);
  const [nameOk, setNameOk] = useState(false);
  const nameDone = useCallback((newName) => {
    setNameOk(true);
    if (newName) setCurrentUser((u) => (u ? { ...u, full_name: newName, name_set: true } : u));
  }, []);
  // The theme index.html already applied (this device's last one, else the OS preference), then
  // refined per-user once we know who's logged in. Starting from what's on screen avoids a flip.
  useEffect(() => {
    if (!currentUser?.id) return;
    const t = readUserTheme(currentUser.id);
    if (t !== null) setLightMode(t);
  }, [currentUser?.id]);
  useEffect(() => {
    applyThemeClass(lightMode);
  }, [lightMode]);

  const toggleLight = useCallback(() => {
    setLightMode((prev) => {
      const next = !prev;
      writeUserTheme(currentUser?.id, next);
      return next;
    });
  }, [currentUser?.id]);

  const isAdmin = currentUser?.role === "admin";
  // Bans show from the User row and from the credit server, whose answer (from admin-only
  // records) clearing your own row can't change. A block with an end date is "blocked until".
  const untilRaw = currentUser?.blockedUntil || credits.blockedUntil;
  const blockedUntil = untilRaw ? new Date(untilRaw) : null;
  const isBlocked = !!(blockedUntil && blockedUntil > new Date());
  // Hasn't confirmed their email: the server refuses everything, and the app asks for the code.
  const isUnverified = credits.unverified === true || (currentUser?.is_verified === false && currentUser?.role !== "admin");
  const isBanned = currentUser?.banned === true || (credits.blocked === true && !isBlocked && !isUnverified);
  // Single source of truth for the effective plan (handles admin, secret, team membership and Pro expiry).
  const effPlan = credits.plan;
  // The plan to show: until the server has answered, the one this account had last time, or "" (then the screens
  // leave it out). Never for deciding what's allowed: that's effPlan.
  const { user: signedInAs } = useAuth();
  const planShown = credits.planKnown ? credits.plan : lastPlan(currentUser?.id || signedInAs?.id);
  useEffect(() => {
    if (credits.planKnown) rememberPlan(currentUser?.id, credits.plan);
  }, [credits.planKnown, credits.plan, currentUser?.id]);
  // The name to show: the signed-in account's from the first moment, so the round picture never starts as another
  // letter while the page loads ("" until it's known).
  const shownName = String(currentUser?.full_name || currentUser?.email || signedInAs?.full_name || signedInAs?.email || "").trim();
  const avatarInitial = shownName.charAt(0).toUpperCase();

  const goHome = useCallback(() => { navigate("/chat"); setSidebarOpen(false); }, [navigate]);
  // Nebulux Code is for Pro and up, admins included: anyone else gets an upgrade popup instead.
  // Unknown until both the account and its plan have loaded (null): only a known "no" blocks it,
  // so an admin clicking Code a moment after the page opens isn't told to upgrade.
  const codeAllowed = !currentUser || !credits.planKnown ? null : CODE_PLANS.includes(credits.plan); // plan only: admins too (owner, 2026-10-05)
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const goCode = useCallback(() => {
    setSidebarOpen(false);
    if (codeAllowed === false) {
      setUpgradeOpen(true);
      return;
    }
    navigate("/chat/code");
  }, [navigate, codeAllowed]);
  const goDesigner = useCallback(() => { navigate("/chat/designer"); setSidebarOpen(false); }, [navigate]);
  const goGames = useCallback(() => { navigate("/chat/games"); setSidebarOpen(false); }, [navigate]);
  const goGameDesigner = useCallback(() => { navigate("/chat/game-designer", { state: { fresh: Date.now() } }); setSidebarOpen(false); }, [navigate]);
  // "Plans" in the account menu, and every Upgrade button: the four plans in a popup (components/PlansDialog.jsx).
  const [plansOpen, setPlansOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const openHelp = useCallback(() => { setHelpOpen(true); setSidebarOpen(false); }, []);
  const goPlans = useCallback(() => { setPlansOpen(true); setSidebarOpen(false); }, []);
  // A shared Code chat that was locked (pages/SharedChat.jsx): once the plan is Pro or higher,
  // it pops up by itself wherever they are in the app.
  useEffect(() => {
    if (!CODE_PLANS.includes(credits.plan)) return;
    let id = null;
    try { id = localStorage.getItem("nx-pending-share"); } catch { /* fine */ }
    if (id && /^[0-9a-f]{24}$/.test(id)) navigate(`/share/${id}`);
  }, [credits.plan, navigate]);
  const goMonitor = useCallback(() => { navigate("/chat/monitor"); setSidebarOpen(false); }, [navigate]);
  const goPromos = useCallback(() => { navigate("/chat/promos"); setSidebarOpen(false); }, [navigate]);
  const newChat = useCallback(() => { conv.createConversation("New Chat"); navigate("/chat"); setSidebarOpen(false); }, [navigate, conv]);
  // ?billing=yearly (from the pricing page's switch) carries on to the Billing page.
  const goBilling = useCallback((productId = "pro") => navigate("/billing", { state: { productId, billing: new URLSearchParams(window.location.search).get("billing") || undefined } }), [navigate]);
  // Back within the app, or to the chat when there is nothing to go back to (a page opened from a link).
  const goBack = useCallback(() => (window.history.state?.idx > 0 ? navigate(-1) : navigate("/chat", { replace: true })), [navigate]);
  // The profile opens over the current page as a history entry of its own, so the page stays
  // behind it and the phone's back button (or a tap outside) closes it.
  const openProfile = useCallback((initialView = "main", from) => {
    const state = location.state || {};
    const alreadyOpen = !!state.profile;
    navigate(location.pathname + location.search, {
      replace: alreadyOpen,
      // profileFrom: the window it was opened from (e.g. Settings), so Back can return there.
      state: { ...state, profile: initialView, profileFrom: from ?? (alreadyOpen ? state.profile : undefined), profileEntry: alreadyOpen ? !!state.profileEntry : true },
    });
  }, [navigate, location]);
  const closeProfile = useCallback(() => {
    const { profile, profileEntry, profileFrom, ...rest } = location.state || {};
    if (!profile) return;
    if (profileEntry && window.history.state?.idx > 0) navigate(-1);
    else navigate(location.pathname + location.search, { replace: true, state: rest });
  }, [navigate, location]);

  const value = {
    currentUser, conv, credits, lightMode, toggleLight,
    isAdmin, isBanned, isBlocked, isUnverified, blockedUntil, effPlan, planShown, avatarInitial, shownName,
    sidebarOpen, setSidebarOpen, codeAllowed, setUpgradeOpen,
    navigate, openHelp, goHome, goCode, goDesigner, goGames, goGameDesigner, goPlans, goMonitor, goPromos, newChat, goBilling, openProfile, closeProfile, goBack,
  };

  return (
    <AppShellContext.Provider value={value}>
      {children}
      {/* The user agreement comes first; the invite reward and the tour wait for it. */}
      {((hasSaved && !authChecked) || (currentUser && !(twoStepOk && termsOk && nameOk))) && (
        <div className="fixed inset-0 z-[98] flex items-center justify-center bg-slate-950" aria-hidden="true">
          <span className="w-8 h-8 rounded-full border-2 border-indigo-400 border-t-transparent animate-spin" />
        </div>
      )}
      {/* Two-step code first (if it's on), then the agreement, then the name. */}
      <TwoStepGate user={currentUser} onDone={twoStepDone} />
      <TermsGate user={twoStepOk ? currentUser : null} onDone={termsDone} />
      {/* Then, once per account: what should Nebulux AI call you (their username). */}
      <NamePrompt user={currentUser} ready={termsOk} onDone={nameDone} />
      {/* A new account's first visit: a short guided tour, or explore alone (after any invite reward). */}
      {upgradeOpen && (
        <div className="fixed inset-0 z-[90] bg-black/60 flex items-center justify-center p-4" onClick={() => setUpgradeOpen(false)}>
          <div onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="upgrade-title" className="w-full max-w-md rounded-2xl bg-[var(--cl-card)] border border-[var(--cl-border)] p-6 shadow-2xl text-[var(--cl-text)]">
            <CodeArt className="w-full h-auto rounded-xl mb-4" />
            <h2 id="upgrade-title" className="font-serif text-2xl">{upgradeOpen?.title || "Upgrade to use Nebulux Code"}</h2>
            <p className="mt-2 text-[14.5px] leading-relaxed text-[var(--cl-muted)]">{upgradeOpen?.text || "Nebulux Code is included with Pro and higher plans. Upgrade to build apps, websites and games with the coding AI."}</p>
            <div className="mt-6 flex justify-end gap-2">
              <button onClick={() => setUpgradeOpen(false)} className="rounded-lg border border-[var(--cl-border)] px-4 py-2 text-[14px] text-[var(--cl-muted)] hover:bg-[color-mix(in_srgb,var(--cl-border)_60%,transparent)]">Not now</button>
              <button onClick={() => { setUpgradeOpen(false); goPlans(); }} className="rounded-lg bg-[var(--cl-text)] px-4 py-2 text-[14px] font-medium text-[var(--cl-bg)] hover:opacity-90">Upgrade</button>
            </div>
          </div>
        </div>
      )}
      <HelpChat open={helpOpen} onClose={() => setHelpOpen(false)} />
      <PlansDialog open={plansOpen} onClose={() => setPlansOpen(false)} plan={planShown} onEnterprise={() => navigate("/enterprise")} />
      <WelcomeTour user={currentUser} shell={value} blocked={!termsOk || !nameOk || isBanned || isBlocked || isUnverified || /^\/chat\/(shop|plans)/.test(location.pathname)} />
    </AppShellContext.Provider>
  );
}