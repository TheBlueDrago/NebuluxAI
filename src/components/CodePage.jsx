import React, { useState, useRef, useEffect, useCallback } from "react";
import { shareChat } from "@/lib/shareChat";
import { askConfirm, askText, showNotice } from "@/lib/dialogs";
import { showShortcuts } from "@/lib/shortcuts";
import Markdown, { CopyButton } from "@/components/chat/Markdown";
import ReportReply from "@/components/chat/ReportReply";
import { RotateCcw, Globe, Github, X, Loader2, FileCode, Upload, LogOut, Maximize2, Minimize2, Share2, Gamepad2, Download } from "lucide-react";
import { downloadChat } from "@/lib/downloadChat";
import { loadDesignerHtmlIntoProject, genProjectId } from "@/lib/designerStore";
import { GAME_DESIGNER_STORE_KEY } from "@/lib/gameDesignerStore";
import { cutNote } from "@/lib/creditCost";
import OutOfCredits from "@/components/chat/OutOfCredits";
import { useEffort, effortFor } from "@/lib/effort";
import { useLocation } from "react-router-dom";
import { streamChat } from "@/lib/aiStream";
import LiveCost from "@/components/chat/LiveCost";
import { elapsedText, setViewing, startActivity, finishActivity, tokenText } from "@/lib/aiActivity";
import EffortPicker from "@/components/chat/EffortPicker";
import BlackholeIcon from "@/components/BlackholeIcon";
import ThinkingDots from "@/components/ThinkingDots";
import SendOrStopButton from "@/components/chat/SendOrStopButton";
import useSteer from "@/hooks/useSteer";
import useBuildMode, { resolveIntent } from "@/hooks/useBuildMode";

// Nebulux Code has no modes: it does whichever the message needs.
const PUBLISH_NOTE = "If the person wants to publish what you built, tell them to say \"publish this to Nebulux Games\" or \"publish this to the Website Designer\" (or press those buttons under your answer); the app opens it there to publish.";
const BOTH_NOTE =
  "There are no modes: you can always both talk and write code, so never say you're in a mode or that you can't write code. " +
  "If the person asks you to make, build, write, fix or change something (a game, a page, an app, a script...), give the FULL working code in fenced code blocks, never partial snippets or placeholders, with a short note on what it does and how to use it. " +
  "If they ask a question or want to plan or talk, answer in plain conversational text, with short snippets only where they help.";
import useStickToBottom from "@/hooks/useStickToBottom";
import { useAutoGrow } from "@/hooks/useAutoGrow";
import { isNetworkError, OFFLINE_NOTE } from "@/lib/netError";
import { secretKeyIn } from "@/lib/privateInfo";
import { historyBlock, historyFromApps, withoutApps } from "@/lib/chatHistory";
import { followUps } from "@/lib/followUps";
import { readAboutMe, aboutMeBlock } from "@/lib/aboutMe";
import AboutMeButton from "@/components/chat/AboutMeButton";
import VoiceInput from "@/components/chat/VoiceInput";
import AiChooser from "@/components/AiChooser";
import { useAppShell } from "@/components/AppShellContext";
import useReplyAnnouncer from "@/hooks/useReplyAnnouncer";
import { appParams } from "@/lib/app-params";
import { Cloud, Monitor, ChevronDown, Check, Plus } from "lucide-react";
import { notifyDone } from "@/lib/prefs";
import { waitForJob, cloudBroke, LOST_NOTE } from "@/lib/cloudSession";
import CodeStats, { recordSession, recordMessage, readStats } from "@/components/code/CodeStats";

// Ideas for someone who hasn't asked Nebulux Code anything yet: tapping one puts it in the box.
const CODE_STARTERS = [
  [BugIcon, "Fix a bug", "My code throws an error. Here it is, explain what's wrong and fix it:"],
  [CalcIcon, "Write a function", "Write a JavaScript function that checks if a password is strong, with comments"],
  [ReadIcon, "Explain code", "Explain what this code does, line by line, in simple words:"],
  [PyIcon, "Learn Python", "Teach me Python loops with 3 short examples and a small exercise"],
];
import { GitBranch, Bug as BugIcon, Calculator as CalcIcon, BookOpenText as ReadIcon, SquareTerminal as PyIcon } from "lucide-react";
import { isErrNote } from "@/lib/errNote";
import NebuluxBrowser from "@/components/code/NebuluxBrowser";
import { BrowserPicker, BrowserSteps, GetChrome } from "@/components/code/BrowserControl";
import { MAX_TURNS, mightBrowse, browserBlock, withoutBlock, turnNote, doSteps, chromeStatus, chromeHands, savedPlace, savePlace } from "@/lib/browserAgent";
import { savedToken, forgetToken, savedRepo, rememberRepo, connect, listRepos, listFiles, readFile, pushFile } from "@/lib/githubClient";

// Nebulux Code, laid out like the Claude-style chat. Two side panels:
// - Browser: search the web and open pages (functions/.../web-browse.js). While it's open, the AI gets
//   the page you opened to work from. The AI can also use it, or your own browser through Nebulux in
//   Chrome, when you ask for something on a website (src/lib/browserAgent.js; Pro and above, like Code).
// - GitHub (only here, not in the designers): connect your account with a token, pick a repo, add
//   files to the chat, and save the AI's code back to the repo.
const MODELS = { ai: "automatic", code: "claude_sonnet_4_6", opus5: "claude_opus_4_8", fable: "claude-sonnet-5" };
const AI_NAMES = { ai: "AI", code: "Galaxy", opus5: "Space", fable: "Nebula" };
// A full web page in a reply (an html code block), to run in the Nebulux Browser.
// "Publish this to Nebulux Games / the Website Designer": which one they mean (null = neither).
const publishTarget = (t) => {
  t = String(t || "");
  if (!/\b(publish|put|send|move|post|upload|add|open|make)\b/i.test(t)) return null;
  if (/\b(nebulux games|game designer|games designer|arcade|as a game|to games|on games|in games)\b/i.test(t)) return "game";
  if (/\b(website designer|site designer|web designer|as a website|to websites?|on websites?|in websites?)\b/i.test(t)) return "site";
  return null;
};
// A web address-friendly name from a page's <title> (or the question that made it).
const slugOf = (html, fallback) => {
  const t = (String(html).match(/<title>([^<]{1,60})<\/title>/i) || [])[1] || fallback || "";
  return t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30) || "my-project";
};
const htmlOf = (text) => {
  const m = String(text || "").match(/```html?\s*\n([\s\S]*?)```/i);
  return m && /<(html|body|canvas|div|script)\b/i.test(m[1]) ? m[1] : "";
};
// Phones (small touch screens) don't get the Nebulux Browser (owner, 2026-10-06).
const isPhone = () => typeof window !== "undefined" && window.matchMedia?.("(max-width: 767px) and (pointer: coarse)").matches;
const PREVIEW_NOTE = "Websites, games and apps you write as one HTML file open and run in the Nebulux Browser next to this chat automatically, so never tell the person to copy the code into a file or explain how to open it in a browser.";
const lastCodeBlock = (text) => {
  const all = [...String(text || "").matchAll(/```[^\n]*\n([\s\S]*?)```/g)];
  return all.length ? all[all.length - 1][1] : "";
};

// The AI can ask the person something with a box of choices (like Claude does):
//   ```ask
//   {"question": "...", "options": ["...", "..."]}
//   ```
const ASK_NOTE = 'When you need the person to decide something before going on, ask with ONE block exactly like this at the end of your reply, with 2 to 4 short options (they can also type their own answer):\n```ask\n{"question": "Which style do you want?", "options": ["Dark and neon", "Clean and white"]}\n```';
const askOf = (text) => {
  const m = String(text || "").match(/```ask\s*\n([\s\S]*?)```/i);
  if (!m) return null;
  try {
    const a = JSON.parse(m[1]);
    const options = (Array.isArray(a.options) ? a.options : []).map(String).filter(Boolean).slice(0, 6);
    return a.question ? { question: String(a.question), options, rest: text.replace(m[0], "").trim() } : null;
  } catch {
    return null;
  }
};

// The AI asks to switch the chat to another of the person's repos; nothing changes until they say yes.
//   ```switch-repo
//   {"repo": "owner/name"}
//   ```
const switchOf = (text) => {
  const m = String(text || "").match(/```switch-repo\s*\n([\s\S]*?)```/i);
  if (!m) return null;
  try {
    const r = String(JSON.parse(m[1]).repo || "");
    return /^[\w.-]+\/[\w.-]+$/.test(r) ? { repo: r, rest: text.replace(m[0], "").trim() } : null;
  } catch {
    return null;
  }
};

function SwitchRepoBox({ repo, current, onYes, done }) {
  return (
    <div className="mt-3 rounded-xl border border-[var(--cl-border)] bg-[var(--cl-card)] p-3 font-sans text-[14px]">
      {done ? (
        <p className="flex items-center gap-2 text-[var(--cl-muted)]"><Check className="w-4 h-4 text-emerald-400" /> {current === repo ? `This chat is now working on ${repo}.` : "Kept the current repository."}</p>
      ) : (
        <>
          <p className="text-[var(--cl-text)] mb-2">Switch this chat to <b>{repo}</b>? Its files replace the ones from {current || "no repository"}.</p>
          <div className="flex gap-2">
            <button onClick={() => onYes(true)} className="rounded-lg bg-[var(--cl-text)] text-[var(--cl-bg)] px-3 py-1.5 text-[13px] font-medium">Switch</button>
            <button onClick={() => onYes(false)} className="rounded-lg border border-[var(--cl-border)] px-3 py-1.5 text-[13px] text-[var(--cl-muted)]">No, keep {current ? current.split("/")[1] : "it"}</button>
          </div>
        </>
      )}
    </div>
  );
}

function AskBox({ ask, onAnswer, disabled }) {
  const [other, setOther] = useState("");
  return (
    <div className="mt-3 rounded-xl border border-[var(--cl-border)] bg-[var(--cl-card)] p-3 font-sans">
      <p className="text-[14px] font-medium text-[var(--cl-text)] mb-2">{ask.question}</p>
      <div className="space-y-1.5">
        {ask.options.map((o, i) => (
          <button key={i} disabled={disabled} onClick={() => onAnswer(o)} className="w-full text-left flex items-center gap-2 rounded-lg border border-[var(--cl-border)] px-3 py-2 text-[13.5px] text-[var(--cl-text)] hover:bg-[var(--cl-hover)] disabled:opacity-50">
            <span className="w-5 h-5 rounded-md bg-[var(--cl-hover)] text-[11px] flex items-center justify-center text-[var(--cl-muted)]">{i + 1}</span>
            {o}
          </button>
        ))}
        <form onSubmit={(e) => { e.preventDefault(); if (other.trim()) onAnswer(other.trim()); }} className="flex gap-1.5">
          <input aria-label="Something else" value={other} onChange={(e) => setOther(e.target.value)} disabled={disabled} placeholder="Other…" className="flex-1 rounded-lg border border-[var(--cl-border)] bg-transparent px-3 py-2 text-[13.5px] outline-none text-[var(--cl-text)] focus:border-[var(--cl-focus)]" />
          <button disabled={disabled || !other.trim()} className="rounded-lg bg-[var(--cl-text)] text-[var(--cl-bg)] px-3 text-[13px] font-medium disabled:opacity-40">Send</button>
        </form>
      </div>
    </div>
  );
}

// Cloud sessions run on the server (nebulux-cloud-jobs), so a reply still finishes if this device
// goes offline or the tab closes; it is picked up when the page is back.
const PENDING_KEY = "nx-code-pending";
const callJob = async (payload) => {
  const token = localStorage.getItem("base44_access_token") || appParams.token;
  const res = await fetch(`/api/apps/${appParams.appId}/functions/cloud-job`, {
    method: "POST",
    headers: { "content-type": "application/json", "X-App-Id": String(appParams.appId), ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok && !data.status) throw Object.assign(new Error(data.error || "Cloud session failed"), { response: { status: res.status, data } });
  return data;
};

function PanelButton({ icon: Icon, label, on, onClick }) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[13.5px] border transition-colors ${
        on ? "bg-[var(--cl-card)] border-[var(--cl-border)] text-[var(--cl-text)]" : "border-transparent text-[var(--cl-muted)] hover:bg-[var(--cl-card)]"
      }`}
    >
      <Icon className="w-4 h-4" />
      {label}
    </button>
  );
}

export default function CodePage({ userInitial }) {
  const shell = useAppShell();
  const credits = shell?.credits || {};
  const userId = shell?.currentUser?.id;
  const plan = shell?.effPlan;
  const u = shell?.currentUser;
  const firstName = String(u?.full_name || u?.email?.split("@")[0] || "there").trim().split(/\s+/)[0];
  const buildMode = useBuildMode("code");
  const [effort, setEffort] = useEffort();
  const [ai, setAi] = useState("code");
  const exhausted = { ai: credits.aiExhausted, code: credits.aiCodeExhausted, opus5: credits.galaxy5Exhausted, fable: credits.space5Exhausted }[ai];
  const spend = (c) => credits.sync?.(c) ?? credits.spendAICode?.(c);
  const [live, setLive] = useState("");
  const [input, setInput] = useState("");
  // The session is kept in this browser (per account), so a refresh or closing the tab loses nothing.
  const codeKey = `nx-code-chat:${shell?.currentUser?.id || "anon"}`;
  // Every Code conversation is a chat (kind "code") in the sidebar list, saved with the account like
  // any chat. The first question starts one; ?c=<id> opens one; New chat starts fresh.
  const conv = shell?.conv;
  const navigate = shell?.navigate;
  const location = useLocation();
  const chatParam = new URLSearchParams(location.search).get("c");
  const [chatId, setChatId] = useState(null);
  const [messages, setMessages] = useState([]);
  const loadedFor = useRef(undefined);
  useEffect(() => {
    if (!conv || loadedFor.current === chatParam) return;
    loadedFor.current = chatParam;
    const c = chatParam && conv.conversations.find((x) => x.id === chatParam && x.kind === "code");
    if (c) { setChatId(c.id); setMessages(c.messages || []); return; }
    if (chatParam) return; // not here yet (still syncing): try again when the list changes
    // The old one-conversation Code (saved on this device) moves into the chat list once.
    let old = [];
    try { old = JSON.parse(localStorage.getItem(codeKey) || "[]"); } catch { /* fine */ }
    if (old.length) {
      const id = conv.createConversation(String(old.find((m) => m.role === "user")?.content || "Code chat").slice(0, 60), "code");
      conv.setConversationMessages(id, old);
      try { localStorage.removeItem(codeKey); } catch { /* fine */ }
      setChatId(id); setMessages(old);
      navigate("/chat/code?c=" + encodeURIComponent(id), { replace: true });
    } else { setChatId(null); setMessages([]); }
  }, [conv, conv?.conversations, chatParam, codeKey, navigate]);
  // Save as it goes; the first message creates the chat (named after the question).
  useEffect(() => {
    if (!conv || !messages.length) return;
    if (chatId) { conv.setConversationMessages(chatId, messages.slice(-80)); return; }
    const id = conv.createConversation(String(messages.find((m) => m.role === "user")?.content || "Code chat").slice(0, 60), "code");
    conv.setConversationMessages(id, messages.slice(-80));
    setChatId(id);
    loadedFor.current = id;
    navigate("/chat/code?c=" + encodeURIComponent(id), { replace: true });
  }, [messages]); // eslint-disable-line react-hooks/exhaustive-deps
  const [loading, setLoading] = useState(false);
  const [focused, setFocused] = useState(false);
  const [panel, setPanel] = useState(""); // "", "browser", "github"
  // Both kinds can open the Nebulux Browser. Cloud: the chat is kept with your account. Local: the
  // session stays in this browser only.
  const [session, setSession] = useState(() => { try { return localStorage.getItem("nx-code-session") || "cloud"; } catch { return "cloud"; } });
  const [sessionMenu, setSessionMenu] = useState(false);
  const pickSession = async (v) => {
    setSessionMenu(false);
    if (v === "cloud" && session !== "cloud" && !(await askConfirm("Switch to a cloud session?\n\nIt runs on Nebulux's servers, so it keeps working even if you close this tab or go offline. It can open the Nebulux Browser and look things up on the web for you.\n\nThe cloud browser is separate from yours: it is NOT signed in to your accounts, so it can't use sites you're logged into."))) return;
    setSession(v);
    try { localStorage.setItem("nx-code-session", v); } catch { /* fine */ }
  };
  const scrollRef = useRef(null);
  const inputBoxRef = useRef(null);
  const reqIdRef = useRef(0);
  const abortRef = useRef(null);

  // This screen shows its own answer as it's written, so a finished one isn't left "unread" in the sidebar.
  useEffect(() => {
    setViewing("code:live");
    return () => setViewing(null);
  }, []);

  // ---- browser ----
  const browserRef = useRef(null);
  const pendingPreview = useRef(null);
  const openPreview = (html, title) => {
    if (isPhone()) return;
    setPanel("browser");
    if (browserRef.current) browserRef.current.preview(html, title);
    else pendingPreview.current = [html, title];
  };
  useEffect(() => {
    if (panel === "browser" && browserRef.current && pendingPreview.current) {
      browserRef.current.preview(...pendingPreview.current);
      pendingPreview.current = null;
    }
  });
  const [wide, setWide] = useState(false);
  // Which browser the AI may use: the one picked, or Nebulux in Chrome when it's added here.
  const [place, setPlace] = useState(savedPlace);
  const [chrome, setChrome] = useState(null);
  const [getChrome, setGetChrome] = useState(false);
  const closeGetChrome = useCallback(() => setGetChrome(false), []);
  // "Set up" in Settings, Connectors opens the how-to here
  useEffect(() => {
    try { if (sessionStorage.getItem("nx-get-chrome")) { sessionStorage.removeItem("nx-get-chrome"); if (!isPhone()) setGetChrome(true); } } catch { /* fine */ }
  }, []);
  useEffect(() => {
    if (isPhone()) return;
    let on = true;
    const check = () => chromeStatus().then((s) => on && setChrome(s));
    check();
    window.addEventListener("nx-chrome", check);
    window.addEventListener("focus", check);
    return () => { on = false; window.removeEventListener("nx-chrome", check); window.removeEventListener("focus", check); };
  }, []);
  const where = isPhone() || place === "off" ? "off" : place !== "panel" && chrome ? "chrome" : "panel";
  const pickPlace = (v) => { setPlace(v); savePlace(v); };
  const panelHands = {
    name: "panel",
    look: async (o) => (browserRef.current ? browserRef.current.look(o) : { closed: true }),
    step: async (s) => {
      setPanel("browser");
      for (let i = 0; i < 40 && !browserRef.current; i++) await new Promise((r) => setTimeout(r, 50));
      return browserRef.current ? browserRef.current.step(s) : { error: "The Nebulux Browser didn't open." };
    },
  };
  // What the AI has done in the browser for the message it's answering: { did, kept, note }
  const workRef = useRef(null);
  const [work, setWorkState] = useState(null);
  const setWork = (w) => { workRef.current = w; setWorkState(w); };
  const [browsing, setBrowsing] = useState(false);

  // ---- github ----
  const [ghToken, setGhToken] = useState(savedToken);
  const [ghUser, setGhUser] = useState("");
  const [repos, setRepos] = useState([]);
  const [repo, setRepo] = useState(() => savedRepo("code"));
  const [files, setFiles] = useState([]);
  const [attached, setAttached] = useState([]); // [{ path, text }]
  const [ghBusy, setGhBusy] = useState("");
  const [ghErr, setGhErr] = useState("");
  useEffect(() => {
    if (!ghToken || repos.length) return;
    setGhBusy("repos");
    listRepos(ghToken)
      .then(setRepos)
      .catch((e) => setGhErr(e.message))
      .finally(() => setGhBusy(""));
  }, [panel, ghToken]);
  useEffect(() => {
    if (!ghToken || !repo) return;
    const r = repos.find((x) => x.full_name === repo);
    setGhBusy("files");
    listFiles(ghToken, repo, r?.branch)
      .then(setFiles)
      .catch((e) => setGhErr(e.message))
      .finally(() => setGhBusy(""));
  }, [panel, ghToken, repo, repos]);
  // Sign in with GitHub in a small window; /github/callback hands the token back here.
  const ghConnect = () => {
    setGhErr("");
    setGhBusy("connect");
    const w = window.open("/github/login", "nx-github", "width=620,height=760");
    if (!w) window.location.href = "/github/login";
  };
  useEffect(() => {
    const got = (t) => {
      if (!t) return;
      setGhBusy("");
      setGhToken(t);
      connect(t).then(setGhUser).catch((e) => setGhErr(e.message));
    };
    const onMsg = (e) => e.origin === window.location.origin && e.data?.type === "nx-github" && got(e.data.token);
    const onStore = (e) => e.key === "bh-github-token" && got(e.newValue);
    window.addEventListener("message", onMsg);
    window.addEventListener("storage", onStore);
    return () => { window.removeEventListener("message", onMsg); window.removeEventListener("storage", onStore); };
  }, []);
  // Add the whole repo to the chat: every text file (no pictures, fonts, videos or lock files),
  // up to ALL_CHARS in total so the AI can still answer (biggest files trimmed first).
  const ALL_CHARS = 400000;
  const SKIP = /\.(png|jpe?g|gif|webp|avif|ico|bmp|svgz?|pdf|zip|gz|tgz|rar|7z|mp4|mov|webm|mp3|wav|ogg|woff2?|ttf|otf|eot|exe|dll|so|bin|wasm|psd|lock)$|(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml)$/i;
  const [allProgress, setAllProgress] = useState("");
  const addAll = async () => {
    const paths = files.filter((f) => !SKIP.test(f));
    if (!paths.length) return showNotice("No text files to add in this repository.");
    setGhErr("");
    setGhBusy("all");
    const got = [];
    let total = 0, skipped = 0;
    try {
      for (let i = 0; i < paths.length; i += 6) {
        setAllProgress(`${Math.min(i + 6, paths.length)}/${paths.length}`);
        const batch = await Promise.all(paths.slice(i, i + 6).map((path) => readFile(ghToken, repo, path).then((text) => ({ path, text })).catch(() => null)));
        for (const f of batch) {
          if (!f || !f.text || /\u0000/.test(f.text.slice(0, 2000))) continue; // unreadable or binary
          const text = f.text.slice(0, 30000);
          if (total + text.length > ALL_CHARS) { skipped++; continue; }
          total += text.length;
          got.push({ path: f.path, text });
        }
      }
      setAttached(got);
      if (skipped) showNotice(`Added ${got.length} files. ${skipped} more didn't fit, so ask about those separately or add them one by one.`);
    } catch (e) {
      setGhErr(e.message);
    } finally {
      setGhBusy("");
      setAllProgress("");
    }
  };
  useEffect(() => {
    if (ghToken && repo && files.length) addAll();
     
  }, [files]);
  const saveToRepo = async (code) => {
    if (!ghToken || !repo) {
      setPanel("github");
      return showNotice("Connect GitHub and pick a repository first.");
    }
    const path = await askText(`Save this code to which file in ${repo}?`, { defaultValue: attached[0]?.path || "index.html", placeholder: "src/app.js" });
    if (!path) return;
    // Nothing goes to GitHub without a yes: show it running first, then ask.
    const html = htmlOf(code) || (/<(html|body|canvas)\b/i.test(code) ? code : "");
    if (html) openPreview(html, `Preview: ${path}`);
    if (!(await askConfirm(`${html ? "This is running in the Nebulux Browser now. " : ""}Push it to ${repo}/${path}?`))) return;
    try {
      const url = await pushFile(ghToken, repo, code, `Update ${path} from Nebulux Code`, path.replace(/^\/+/, ""));
      showNotice(`Saved to ${repo}/${path}.\n${url}`);
    } catch (e) {
      showNotice(e.message);
    }
  };

  // ---- asking ----
  const runPrompt = async (text, before = messages.length, whichAi = ai) => {
    const past = messages.slice(0, before);
    // The AI gets a browser to use only when the message could need one (or it was just using one).
    const lastAi = [...past].reverse().find((m) => m.role === "ai");
    const wasBrowsing = !!lastAi?.did?.length;
    let hands = null;
    if (where !== "off" && (wasBrowsing || mightBrowse(text))) {
      // "Try it out": the page it made runs in the Nebulux Browser, so that's where it's tried
      const ownOpen = !!browserRef.current?.current?.()?.own && /\b(test|try|check|play|click|press|use it|work)\b/i.test(text);
      hands = where === "chrome" && !ownOpen ? (chrome?.off ? null : chromeHands) : panelHands;
    }
    // What came from a connected app never goes along while the AI uses a browser (lib/chatHistory.js).
    const fromApps = !hands && historyFromApps(past);
    let context = aboutMeBlock(readAboutMe(userId)) + historyBlock(hands ? withoutApps(past) : past) + q.steerBlock();
    if (attached.length) context += `Files from the GitHub repo ${repo}:\n\n` + attached.map((f) => `${f.path}:\n\`\`\`\n${f.text}\n\`\`\``).join("\n\n") + "\n\n";
    if (before === 0) recordSession(userId);
    setMessages((m) => [...m, { role: "user", content: text }]);
    setInput("");
    setLoading(true);
    setLive("");
    const myId = ++reqIdRef.current;
    // The credits and time keep counting while it works through messages one after another;
    // they reset only once it has stopped and you ask again (owner, 2026-10-12).
    if (!runRef.current.active) runRef.current = { active: true, start: Date.now(), tokens: 0 };
    const t0 = runRef.current.start;
    const stopped = () => reqIdRef.current !== myId;
    setWork(null);
    // Only when the person (or the AI, for a preview) has the browser open: use what's on it.
    // It never opens by itself for a question (owner, 2026-10-12).
    if (browserRef.current && hands?.name !== "panel") {
      const cur = browserRef.current.current();
      if (cur?.type === "page" && cur.text) context += `The person has this web page open in the Nebulux Browser (${cur.url}):\n${cur.text.slice(0, 8000)}\n\n`;
      // An open browser never means "search the web for this" (owner, 2026-10-12): only the page already open is shared.
    }
    if (reqIdRef.current !== myId) return;
    // No modes (they were removed): Code talks and writes code, whichever the message needs.
    const intent = resolveIntent(text, "discuss"); // only picks the effort level now
    try {
      const modeNote = BOTH_NOTE + "\n" + PUBLISH_NOTE + (isPhone() ? "" : "\n" + PREVIEW_NOTE);
      const eff = effortFor(effort, text, { build: intent.build });
      abortRef.current?.abort();
      const abort = new AbortController();
      abortRef.current = abort;
      const repoNote = ghToken && repos.length ? `\nThe person's GitHub repositories: ${repos.slice(0, 100).map((r) => r.full_name).join(", ")}. This chat is working on: ${repo || "none"}. If they ask to switch, open or work on a different one of these repositories, don't pretend you switched: reply with one short sentence and ONE block exactly like this (the app asks them to confirm, then loads it):\n\`\`\`switch-repo\n{"repo": "owner/name"}\n\`\`\`\n` : "";
      const req = { prompt: `${modeNote}\n${ASK_NOTE}${repoNote}\n\n${context}${text}`, question: text, model: MODELS[whichAi] || MODELS.code, effort: eff, ...(fromApps ? { fromApps: true } : {}) };
      let res;
      if (hands) {
        // With the browser: the AI answers, or ends with a few steps to do. They're done, it sees the page, and goes on.
        let did = [], kept = [], page = wasBrowsing || hands.name === "panel" ? await hands.look({ picture: false }) : { closed: true };
        for (let turn = 0; ; turn++) {
          if (stopped()) return;
          const wrote = kept.length ? `\n\n[What you've written for this message so far]\n${kept.join("\n\n")}` : "";
          // a page with hardly any words on it (a picture, a game, a map) is sent as a small picture too
          const pic = page?.picture && String(page.text || "").length < 400 ? { images: [{ mimeType: "image/jpeg", data: page.picture }] } : {};
          res = await streamChat({ ...req, prompt: req.prompt + wrote + turnNote(did, page), browser: true, noWeb: true, ...(turn ? { noApps: true } : {}), ...pic }, (soFar) => {
            if (!stopped()) setLive(withoutBlock(soFar));
          }, { signal: abort.signal, activity: { key: "code:live", where: "code", label: "Nebulux Code", question: text, ai: whichAi } });
          if (stopped()) return;
          const block = browserBlock(res.content);
          const said = withoutBlock(res.content);
          if (!block || res.cut) { res = { ...res, content: [...kept, said].join("\n\n") }; break; }
          if (turn >= MAX_TURNS - 1) { res = { ...res, content: [...kept, said, `I've done a lot of steps for one message, so I stopped here. Say "keep going" and I'll carry on.`].join("\n\n") }; break; }
          spend(res.credits);
          if (Number.isFinite(res.used)) runRef.current.tokens = (runRef.current.tokens || 0) + res.used;
          setLive("");
          // A page it just wrote: run it in the Nebulux Browser, and use that one from here on.
          const made = htmlOf(said);
          if (made) { kept = [...kept, said]; openPreview(made, text.slice(0, 40)); hands = panelHands; await new Promise((r) => setTimeout(r, 900)); }
          setWork({ did, kept, note: made ? "Trying it out" : said.replace(/\s+/g, " ").slice(0, 160) });
          if (block.error) { did = [...did, { ok: false, text: block.error }]; continue; }
          const soFar = did;
          const r = await doSteps(hands, block.steps, { stopped, onDid: (d) => !stopped() && setWork({ ...workRef.current, did: [...soFar, ...d] }) });
          if (stopped()) return;
          did = [...soFar, ...r.did];
          page = r.page;
          setWork({ ...workRef.current, did });
        }
      } else {
        let j = null;
        if (session === "cloud") {
          const id = (crypto.randomUUID?.() || String(Date.now()) + Math.random().toString(36).slice(2)).replace(/[^a-zA-Z0-9-]/g, "");
          // the live time under the answer (cloud answers arrive all at once, so it counts time)
          startActivity("code:live", { where: "code", label: "Nebulux Code", question: text, ai: whichAi });
          try {
            await callJob({ action: "start", id, body: req });
            try { localStorage.setItem(PENDING_KEY, JSON.stringify({ id, text })); } catch { /* fine */ }
            j = await waitForJob(callJob, id, { signal: abort.signal });
          } catch (e) {
            // Stopped, offline or signed out: said as it is. Any other "no" means the cloud part is down.
            if (!e?.response || e.response.status === 401) { finishActivity("code:live", "error"); throw e; }
            j = { status: "missing", error: e.response.data?.error };
          }
          finishActivity("code:live", "done");
          try { localStorage.removeItem(PENDING_KEY); } catch { /* fine */ }
          if (stopped()) return;
          if (j.status !== "done" && !cloudBroke(j)) throw Object.assign(new Error(j.error || LOST_NOTE), { response: { data: { error: j.error || LOST_NOTE, credits: j.credits } } });
        }
        // A local session, or the cloud part itself is down: ask the AI directly, so there's an answer either way.
        res = j?.status === "done" ? j : await streamChat(req, (soFar) => {
          if (!stopped()) setLive(soFar);
        }, { signal: abort.signal, activity: { key: "code:live", where: "code", label: "Nebulux Code", question: text, ai: whichAi } });
      }
      if (reqIdRef.current !== myId) return;
      setLive("");
      spend(res.credits);
      const content = res.content ?? "";
      const did = workRef.current?.did?.length ? { did: workRef.current.did.slice(-60) } : {};
      setWork(null);
      recordMessage(userId, whichAi, text.length + content.length);
      notifyDone(content);
      if (Number.isFinite(res.used)) runRef.current.tokens = (runRef.current.tokens || 0) + res.used;
      // the connected apps it read (a cloud session sends them inside its credits: functions/v1/cloud-chat.js)
      const read = res.read?.length ? res.read : res.credits?.read || [];
      const used = { ms: Date.now() - t0, ...(Number.isFinite(res.used) ? { tokens: runRef.current.tokens } : {}), ...(read.length ? { read } : {}), ...(fromApps ? { apps: true } : {}) };
      setMessages((m) => [...m, { role: "ai", content: res.cut ? `${content.trimEnd()}…\n\n${cutNote(res)}` : content, used, ...did, ...(res.more ? { more: true } : {}) }]);
      // Built a page: run it in the Nebulux Browser right away.
      const page = htmlOf(content);
      if (page && !(did.did && browserRef.current?.current?.()?.own)) openPreview(page, text.slice(0, 40));
    } catch (e) {
      if (reqIdRef.current !== myId) return;
      setLive("");
      const data = e?.response?.data;
      if (data?.credits) spend(data.credits);
      const did = workRef.current?.did?.length ? { did: workRef.current.did.slice(-60) } : {};
      setWork(null);
      setMessages((m) => [...m, { role: "ai", err: true, ...did, content: data?.error ? String(data.error) : isNetworkError(e) ? OFFLINE_NOTE : "Sorry, something went wrong. Please try again." }]);
    } finally {
      if (reqIdRef.current === myId) {
        setLoading(false);
        runRef.current = { active: false, start: 0, tokens: 0 };
      }
    }
  };

  // A cloud reply that was still running when the page closed: pick it up.
  useEffect(() => {
    let p = null;
    try { p = JSON.parse(localStorage.getItem(PENDING_KEY) || "null"); } catch { /* fine */ }
    if (!p?.id) return;
    setMessages((m) => (m.length ? m : [{ role: "user", content: p.text || "" }]));
    setLoading(true);
    waitForJob(callJob, p.id).then((j) => {
      try { localStorage.removeItem(PENDING_KEY); } catch { /* fine */ }
      if (j.credits) spend(j.credits);
      setMessages((m) => [...m, j.status === "done" ? { role: "ai", content: j.content || "" } : { role: "ai", err: true, content: cloudBroke(j) ? LOST_NOTE : j.error }]);
    }).finally(() => setLoading(false));
     
  }, []);

  const q = useSteer();
  useStickToBottom(scrollRef, [messages, loading, live], messages.filter((m) => m.role === "user").length);

  const runRef = useRef({ active: false, start: 0, tokens: 0 });
  const stop = (steerArg) => {
    const steer = steerArg === true;
    if (!steer) runRef.current = { active: false, start: 0, tokens: 0 };
    reqIdRef.current++;
    abortRef.current?.abort();
    setTimeout(() => spend(), 2500);
    setLoading(false);
    setInput("");
    const w = workRef.current;
    if (live.trim() || w?.did?.length) {
      setMessages((m) => [...m, { role: "ai", content: `${[...(w?.kept || []), live.trimEnd()].filter(Boolean).join("\n\n")}\n\n_(${steer ? "interrupted" : "stopped"})_`.trim(), ...(w?.did?.length ? { did: w.did.slice(-60) } : {}) }]);
      setLive("");
    }
    setWork(null);
  };

  // ---- publishing what Code built: opens it in the Website Designer or the Nebulux Games designer,
  // where it's published the usual way (names, plan limits and safety checks all apply there).
  const lastHtml = () => { for (let i = messages.length - 1; i >= 0; i--) { const h = messages[i].role === "ai" && htmlOf(messages[i].content); if (h) return { html: h, q: messages[i - 1]?.content || "" }; } return null; };
  const publishTo = (kind, page = lastHtml()) => {
    if (!page) return false;
    const name = slugOf(page.html, page.q);
    if (kind === "game") {
      try { localStorage.setItem(GAME_DESIGNER_STORE_KEY, JSON.stringify({ gameName: name, title: (String(page.html).match(/<title>([^<]{1,60})<\/title>/i) || [])[1] || "", genre: "arcade", messages: [{ role: "ai", content: page.html }], projectId: genProjectId() })); } catch { /* fine */ }
      navigate("/chat/game-designer");
    } else {
      loadDesignerHtmlIntoProject(name, page.html, "code");
      navigate("/chat/designer/build");
    }
    return true;
  };

  const answer = (text) => {
    if (loading || exhausted) return;
    runPrompt(text);
  };

  const send = async () => {
    const text = input.trim();
    if (!text) return;
    if (secretKeyIn(text) && !(await askConfirm("This looks like it has a secret key (like an API key or access token) in it. Anyone who gets it can use that account, so replace it with something like YOUR_API_KEY first. Send it anyway?"))) return;
    const target = !loading && publishTarget(text);
    if (target) {
      const where = target === "game" ? "Nebulux Games" : "the Website Designer";
      setInput("");
      if (!lastHtml()) {
        setMessages((m) => [...m, { role: "user", content: text }, { role: "ai", content: `There's nothing to publish yet. Ask me to make a ${target === "game" ? "game" : "page"} first, then say "publish this to ${where}".` }]);
        return;
      }
      setMessages((m) => [...m, { role: "user", content: text }, { role: "ai", content: `Opening it in ${where}. Give it a name and press **Publish** there.` }]);
      setTimeout(() => publishTo(target), 700);
      return;
    }
    // Sent while it's still answering: it stops where it is (what it wrote stays) and answers this right
    // away, told what it had written so it can carry on. Nothing waits in a queue (owner, 2026-11-02).
    // The credits and time keep counting.
    if (loading) {
      setInput("");
      q.setSteer(live);
      stop(true);
      runPrompt(text);
      return;
    }
    if (exhausted) return;
    runPrompt(text);
  };

  const retryLast = () => {
    const n = messages.length;
    if (loading || exhausted || n < 2 || messages[n - 1].role !== "ai" || messages[n - 2].role !== "user") return;
    const question = messages[n - 2].content;
    setMessages((m) => m.slice(0, -2));
    runPrompt(question, n - 2);
  };

  const queued = loading;
  useAutoGrow(inputBoxRef, input, panel);
  const canSend = input.trim().length > 0 && (queued || !exhausted);

  const newCodeChat = () => {
    if (loading) stop();
    setMessages([]);
    setAttached([]);
    setChatId(null);
    loadedFor.current = null;
    navigate("/chat/code");
  };

  // Keyboard shortcuts, the same as Chat: Esc stops the answer, "/" jumps to the message box,
  // Ctrl+Shift+O (Cmd+Shift+O on a Mac) starts a new Code chat.
  const keysRef = useRef({});
  keysRef.current = { stop: loading ? () => stop() : null, newChat: newCodeChat };
  useEffect(() => {
    const onKey = (e) => {
      if (e.defaultPrevented || e.isComposing) return;
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName) || e.target?.isContentEditable;
      if (document.querySelector('[aria-modal="true"]')) return;
      if (e.key === "Escape" && keysRef.current.stop) {
        e.preventDefault();
        keysRef.current.stop();
      } else if (e.key === "?" && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        showShortcuts();
      } else if (e.key === "/" && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        inputBoxRef.current?.focus();
      } else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "o") {
        e.preventDefault();
        keysRef.current.newChat();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const announce = useReplyAnnouncer(messages, loading, "code");
  const empty = messages.length === 0 && !loading;

  return (
    <div className="w-full h-full flex">
      <div className="flex-1 min-w-0 h-full flex flex-col relative">
        <p className="sr-only" role="status" aria-live="polite">{announce}</p>
        {/* top bar: the two panels */}
        <div className="h-12 shrink-0 flex items-center justify-end gap-1 px-3 pl-14 sm:pl-3">
          {messages.length > 0 && <PanelButton icon={Download} label="Download" on={false} onClick={() => downloadChat(String(messages.find((m) => m.role === "user")?.content || "Nebulux Code chat").slice(0, 80), messages)} />}
          {messages.length > 0 && <PanelButton icon={Share2} label="Share" on={false} onClick={() => shareChat({ kind: "code", title: String(messages.find((m) => m.role === "user")?.content || "Nebulux Code chat").slice(0, 80), messages })} />}
          {messages.length > 0 && <PanelButton icon={Plus} label="New chat" on={false} onClick={newCodeChat} />}
          {!isPhone() && <PanelButton icon={Globe} label="Browser" on={panel === "browser"} onClick={() => setPanel((p) => (p === "browser" ? "" : "browser"))} />}
          <PanelButton icon={Github} label={ghToken ? (repo ? repo.split("/")[1] : "GitHub") : "Connect GitHub"} on={panel === "github"} onClick={() => setPanel((p) => (p === "github" ? "" : "github"))} />
        </div>

        <div className="flex-1 min-h-0 flex flex-col">
          <div ref={scrollRef} className={empty ? "flex-1 min-h-0 overflow-y-auto px-4 pb-6" : "flex-1 min-h-0 overflow-y-auto pt-2 pb-6 space-y-6 px-[max(1rem,calc((100%_-_48rem)/2))]"}>
            {empty && (
              <div className="w-full max-w-3xl mx-auto pt-4">
                <div className="flex items-center gap-2.5 mb-8">
                  <BlackholeIcon className="w-8 h-8" />
                  <h1 className="text-[24px] sm:text-[28px] text-[var(--cl-text)] tracking-tight">What's up next, {firstName}?</h1>
                </div>
                {/* Before the first message there's nothing to count, so show things to try instead of zeros. */}
                {readStats(userId).msgs.length ? (
                  <CodeStats userId={userId} names={AI_NAMES} />
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {CODE_STARTERS.map(([StartIcon, title, prompt]) => (
                      <button
                        key={title}
                        type="button"
                        onClick={() => {
                          setInput(prompt);
                          requestAnimationFrame(() => { const el = document.querySelector("textarea"); if (el) { el.focus(); el.setSelectionRange(prompt.length, prompt.length); } });
                        }}
                        className="text-left rounded-2xl bg-[var(--cl-card)] border border-[var(--cl-border)] px-4 py-3 hover:bg-[var(--cl-hover)] transition-colors"
                      >
                        <span className="text-[15px] font-medium text-[var(--cl-text)]"><StartIcon className="inline-block w-4 h-4 mr-1.5 -mt-0.5 text-[var(--cl-faint)]" aria-hidden="true" />{title}</span>
                        <span className="block text-[13px] text-[var(--cl-faint)] mt-0.5 truncate">{prompt}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
            {messages.map((m, i) => (
              <div key={i} className={`flex items-end gap-2 ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                <div className={m.role === "user" ? "max-w-[80%] min-w-0 px-4 py-2.5 rounded-2xl whitespace-pre-wrap [overflow-wrap:anywhere] bg-[var(--cl-hover)] text-[var(--cl-text)] text-[15px] leading-relaxed" : "w-full min-w-0 text-[var(--cl-text)] text-[15.5px] leading-[1.7] font-serif"}>
                  {m.role === "user" ? (
                    m.content
                  ) : (
                    <>
                      <BrowserSteps did={m.did} />
                      {(() => {
                        const sw = switchOf(m.content);
                        if (sw) return (
                          <>
                            {sw.rest && <Markdown text={sw.rest} />}
                            <SwitchRepoBox repo={sw.repo} current={repo} done={!!m.switchDone} onYes={(yes) => {
                              if (yes) {
                                if (!repos.some((r) => r.full_name === sw.repo)) return showNotice(`${sw.repo} isn't one of your repositories.`);
                                setRepo(sw.repo); rememberRepo("code", sw.repo); setAttached([]);
                              }
                              setMessages((all) => all.map((x, k) => (k === i ? { ...x, switchDone: true } : x)));
                            }} />
                          </>
                        );
                        const ask = askOf(m.content);
                        if (!ask) return <Markdown text={m.content} note={isErrNote(m)} />;
                        return (
                          <>
                            {ask.rest && <Markdown text={ask.rest} />}
                            <AskBox ask={ask} onAnswer={answer} disabled={i !== messages.length - 1 || loading} />
                          </>
                        );
                      })()}
                      {i === messages.length - 1 && !loading && !exhausted && isErrNote(m) && (
                        <button type="button" onClick={retryLast} className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-[var(--cl-text)] px-3 py-1.5 text-xs font-semibold text-[var(--cl-bg)]">
                          <RotateCcw className="w-3.5 h-3.5" /> Try again
                        </button>
                      )}
                      <div className="flex flex-wrap justify-end gap-1 mt-1 -mb-1 font-sans">
                        {htmlOf(m.content) && (
                          <button type="button" onClick={() => openPreview(htmlOf(m.content), "Preview")} title="Run it in the Nebulux Browser" className="inline-flex items-center gap-1 p-1 rounded-md text-[12px] text-[var(--cl-faint)] hover:text-[var(--cl-text)]">
                            ▶ Preview
                          </button>
                        )}
                        {htmlOf(m.content) && (
                          <>
                            <button type="button" onClick={() => publishTo("site", { html: htmlOf(m.content), q: messages[i - 1]?.content || "" })} title="Open this in the Website Designer to publish it" className="inline-flex items-center gap-1 p-1 rounded-md text-[12px] text-[var(--cl-faint)] hover:text-[var(--cl-text)]">
                              <Globe className="w-3.5 h-3.5" /> Website Designer
                            </button>
                            <button type="button" onClick={() => publishTo("game", { html: htmlOf(m.content), q: messages[i - 1]?.content || "" })} title="Open this in Nebulux Games to publish it" className="inline-flex items-center gap-1 p-1 rounded-md text-[12px] text-[var(--cl-faint)] hover:text-[var(--cl-text)]">
                              <Gamepad2 className="w-3.5 h-3.5" /> Nebulux Games
                            </button>
                          </>
                        )}
                        {lastCodeBlock(m.content) && (
                          <button type="button" onClick={() => saveToRepo(lastCodeBlock(m.content))} title="Save this code to your GitHub repo" className="inline-flex items-center gap-1 p-1 rounded-md text-[12px] text-[var(--cl-faint)] hover:text-[var(--cl-text)]">
                            <Upload className="w-3.5 h-3.5" /> Save to GitHub
                          </button>
                        )}
                        {i === messages.length - 1 && !loading && !exhausted && (
                          <button type="button" onClick={retryLast} title="Try again (counts toward your limit)" aria-label="Try again" className="p-1 rounded-md text-[var(--cl-faint)] hover:text-[var(--cl-text)]">
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <CopyButton getText={() => m.content} label="Copy reply" className="p-1 rounded-md text-[var(--cl-faint)] hover:text-[var(--cl-text)]" />
                        {m.used && (
                          <span className="text-[11.5px] text-[var(--cl-faint)] px-1" title="What this answer used">
                            {m.used.read?.length ? `Read ${m.used.read.join(" and ")} · ` : ""}{m.used.tokens != null ? `Used ${tokenText(m.used.tokens)} tokens · ` : m.used.credits != null ? `Used ${m.used.credits} credit${m.used.credits === 1 ? "" : "s"} · ` : ""}took {elapsedText(m.used.ms)}
                          </span>
                        )}
                        <ReportReply question={messages[i - 1]?.role === "user" ? messages[i - 1].content : ""} reply={m.content} />
                      </div>
                      {i === messages.length - 1 && !loading && !exhausted && (
                        <div className="flex flex-wrap gap-1.5 mt-2 font-sans">
                          {(m.more ? ["Keep going from exactly where you stopped."] : isErrNote(m) ? [] : followUps(messages[i - 1]?.role === "user" ? messages[i - 1].content : "", m.content)).map((f) => (
                            <button key={f} type="button" onClick={() => runPrompt(f)} className="px-2.5 py-1 rounded-lg border border-[var(--cl-border)] text-[12.5px] text-[var(--cl-muted)] hover:bg-[var(--cl-card)]">
                              {f}
                            </button>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            ))}
            {loading && work && <BrowserSteps did={work.did} working note={work.note} />}
            {loading && live && (
              <div className="w-full min-w-0 text-[var(--cl-text)] text-[15.5px] leading-[1.7] font-serif">
                <Markdown text={live.replace(/```(ask|switch-repo)[\s\S]*$/i, "")} />
                <span className="inline-block w-1.5 h-4 ml-0.5 align-middle bg-[var(--cl-accent)] animate-pulse" />
                <LiveCost activityKey="code:live" className="mt-1 font-sans" since={runRef.current.start} extra={runRef.current.tokens} />
              </div>
            )}
            {loading && !live && (
              <div className="flex items-center gap-2.5 text-[var(--cl-muted)]">
                <ThinkingDots />
                {browsing && <span className="text-sm">Searching the web…</span>}
                <LiveCost activityKey="code:live" since={runRef.current.start} extra={runRef.current.tokens} />
              </div>
            )}
          </div>

          {/* message box */}
          <div className="w-full max-w-3xl mx-auto px-3 sm:px-4 pb-3">
            {empty && (
              <div className="mb-2 flex flex-wrap items-center gap-1.5 text-[14px]">
                <div className="relative">
                  <button onClick={() => setSessionMenu((o) => !o)} className="flex items-center gap-1.5 rounded-lg bg-[var(--cl-card)] px-2.5 py-1 text-[var(--cl-text)]">
                    {session === "cloud" ? <Cloud className="w-4 h-4" /> : <Monitor className="w-4 h-4" />}
                    {session === "cloud" ? "Cloud" : "Local"}
                    <ChevronDown className="w-3.5 h-3.5 text-[var(--cl-muted)]" />
                  </button>
                  {sessionMenu && (
                    <div className="absolute z-30 left-0 mt-1 w-72 rounded-xl border border-[var(--cl-border)] bg-[var(--cl-card)] shadow-xl p-1 text-left">
                      {[
                        ["local", Monitor, "Local", "Runs in this tab while it's open."],
                        ["cloud", Cloud, "Cloud", "Runs on Nebulux's servers. Keeps working if you close the tab or go offline."],
                      ].map(([v, Icon, l, d]) => (
                        <button key={v} onClick={() => pickSession(v)} className="w-full flex items-start gap-2.5 rounded-lg px-2.5 py-2 hover:bg-[var(--cl-hover)]">
                          <Icon className="w-4 h-4 mt-0.5 text-[var(--cl-muted)]" />
                          <span className="flex-1">
                            <span className="block text-[13.5px] text-[var(--cl-text)]">{l}</span>
                            <span className="block text-[12px] text-[var(--cl-muted)]">{d}</span>
                          </span>
                          {session === v && <Check className="w-4 h-4 mt-0.5 text-[var(--cl-text)]" />}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                {ghToken ? (
                  <select aria-label="GitHub project" value={repo} onChange={(e) => { setRepo(e.target.value); rememberRepo("code", e.target.value); setAttached([]); }} className="rounded-lg bg-[var(--cl-card)] px-2.5 py-1.5 outline-none text-[var(--cl-text)] max-w-[16rem]">
                    <option value="">{ghBusy === "repos" ? "Loading repositories…" : "Choose repo"}</option>
                    {repos.map((r) => (
                      <option key={r.full_name} value={r.full_name}>{r.full_name}</option>
                    ))}
                  </select>
                ) : (
                  <button onClick={ghConnect} className="flex items-center gap-1.5 rounded-lg bg-[var(--cl-card)] px-2.5 py-1 text-[var(--cl-text)]">
                    <Github className="w-4 h-4" /> Sign in with GitHub
                  </button>
                )}
                {ghToken && repo && (
                  <span className="flex items-center gap-1.5 rounded-lg bg-[var(--cl-card)] px-2.5 py-1 text-[var(--cl-text)]">
                    <GitBranch className="w-4 h-4 text-[var(--cl-muted)]" />
                    {repos.find((r) => r.full_name === repo)?.branch || "main"}
                  </span>
                )}
              </div>
            )}
            {exhausted && !loading && <OutOfCredits tier={{ ai: "ai", code: "aiCode", opus5: "galaxy5", fable: "space5" }[ai]} />}
            {attached.length > 8 && (
              <div className="flex flex-wrap gap-1.5 mb-2">
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--cl-border)] bg-[var(--cl-card)] px-2.5 py-1 text-[12.5px] text-[var(--cl-muted)]">
                  <FileCode className="w-3.5 h-3.5" /> {repo}: {attached.length} files ({Math.round(attached.reduce((a, f) => a + f.text.length, 0) / 1000)}k characters)
                  <button onClick={() => setAttached([])} aria-label="Remove all files" className="hover:text-[var(--cl-text)]"><X className="w-3 h-3" /></button>
                </span>
              </div>
            )}
            {attached.length > 0 && attached.length <= 8 && (
              <div className="flex flex-wrap gap-1.5 mb-2">
                {attached.map((f) => (
                  <span key={f.path} className="inline-flex items-center gap-1 rounded-lg border border-[var(--cl-border)] bg-[var(--cl-card)] px-2 py-1 text-[12.5px] text-[var(--cl-muted)]">
                    <FileCode className="w-3.5 h-3.5" />
                    {f.path}
                    <button onClick={() => setAttached((a) => a.filter((x) => x.path !== f.path))} aria-label={`Remove ${f.path}`} className="hover:text-[var(--cl-text)]">
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
            <div className="claude-composer bg-[var(--cl-card)] border border-[var(--cl-border)] rounded-2xl shadow-[0_4px_20px_rgba(0,0,0,.25)] focus-within:border-[var(--cl-focus)] transition-colors">
              <div className="flex items-end gap-2">
                <textarea aria-label="Message Nebulux Code"
                  ref={inputBoxRef}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      send();
                    }
                  }}
                  onFocus={() => setFocused(true)}
                  onBlur={() => setFocused(false)}
                  placeholder={panel === "browser" ? "Ask anything (it can see the page you have open)…" : "Describe a task or ask a question"}
                  rows={empty ? 2 : 1}
                  className="flex-1 bg-transparent resize-none outline-none text-[var(--cl-text)] placeholder:text-[var(--cl-faint)] px-4 pt-3.5 pb-1 max-h-60 text-[15px]"
                />
                <SendOrStopButton busySend loading={loading} focused={focused} queued={queued} canSend={canSend} onSend={send} onStop={stop} gradient="from-[var(--cl-accent)] to-[var(--cl-accent2)]" />
              </div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-2 pb-1">
                <VoiceInput onText={(t) => setInput((cur) => (cur.trim() ? `${cur.trimEnd()} ${t}` : t))} />
                <AboutMeButton userId={userId} />
                <span className="flex-1" />
                {!isPhone() && <BrowserPicker where={where} chrome={chrome} onPick={pickPlace} onGet={() => setGetChrome(true)} />}
                <AiChooser value={ai} onChange={setAi} plan={plan} allowFable={true} />
                <EffortPicker value={effort} onChange={setEffort} />
              </div>
            </div>
            {!empty && <p className="text-center text-[11.5px] text-[var(--cl-faint)] mt-2">Nebulux AI can make mistakes. Check important info, and never share passwords or card numbers with it.</p>}
          </div>
        </div>
      </div>

      {getChrome && <GetChrome found={!!chrome} onClose={closeGetChrome} />}

      {/* side panel */}
      {panel && (
        <aside className={`${wide ? "fixed inset-0 z-50" : "fixed inset-0 z-40 sm:static sm:z-auto sm:w-[50%] sm:max-w-[760px]"} h-full flex flex-col bg-[var(--cl-side)] border-l border-[var(--cl-border)] text-[var(--cl-text)]`}>
          <div className="h-12 shrink-0 flex items-center gap-2 px-3 border-b border-[var(--cl-border)]">
            {panel === "browser" ? <Globe className="w-4 h-4 text-[var(--cl-muted)]" /> : <Github className="w-4 h-4 text-[var(--cl-muted)]" />}
            <span className="text-[14px] font-medium flex-1">{panel === "browser" ? "Nebulux Browser" : "GitHub"}</span>
            <button onClick={() => setWide((w) => !w)} className="hidden sm:block p-1.5 rounded-lg hover:bg-[var(--cl-card)] text-[var(--cl-muted)]" title={wide ? "Back to normal size" : "Full screen"} aria-label={wide ? "Back to normal size" : "Full screen"}>
              {wide ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
            <button onClick={() => setPanel("")} className="p-1.5 rounded-lg hover:bg-[var(--cl-card)] text-[var(--cl-muted)]" aria-label="Close panel">
              <X className="w-4 h-4" />
            </button>
          </div>

          {panel === "browser" && !isPhone() ? (
            <NebuluxBrowser ref={browserRef} control />
          ) : (
            <div className="flex-1 min-h-0 flex flex-col p-3 gap-3">
              {!ghToken ? (
                <div className="space-y-2.5 text-[13.5px] text-[var(--cl-muted)]">
                  <p>Connect your GitHub account to work on your repositories here: add their files to the chat, and save the AI's code back.</p>
                  <button onClick={ghConnect} className="w-full flex items-center justify-center gap-2 rounded-lg bg-[var(--cl-text)] text-[var(--cl-bg)] py-2 font-medium">
                    <Github className="w-4 h-4" /> {ghBusy === "connect" ? "Waiting for GitHub…" : "Sign in with GitHub"}
                  </button>
                  <p className="text-[12px]">You log in on GitHub and approve access to your repositories. Nothing to copy or paste.</p>
                </div>
              ) : (
                <>
                  <div className="flex items-center gap-2 text-[13px] text-[var(--cl-muted)]">
                    <Github className="w-4 h-4" />
                    <span className="flex-1">Connected{ghUser ? ` as ${ghUser}` : ""}</span>
                    <button onClick={() => { forgetToken(); setGhToken(""); setRepos([]); setFiles([]); setAttached([]); }} className="flex items-center gap-1 hover:text-[var(--cl-text)]">
                      <LogOut className="w-3.5 h-3.5" /> Disconnect
                    </button>
                  </div>
                  <select aria-label="GitHub project" value={repo} onChange={(e) => { setRepo(e.target.value); rememberRepo("code", e.target.value); setAttached([]); }} className="w-full rounded-lg bg-[var(--cl-card)] border border-[var(--cl-border)] px-3 py-2 text-[13.5px] outline-none text-[var(--cl-text)]">
                    <option value="">{ghBusy === "repos" ? "Loading repositories…" : "Choose repo"}</option>
                    {repos.map((r) => (
                      <option key={r.full_name} value={r.full_name}>{r.full_name}{r.private ? " (private)" : ""}</option>
                    ))}
                  </select>
                  {repo && (
                    <div className="rounded-lg border border-[var(--cl-border)] bg-[var(--cl-card)] px-3 py-2.5 text-[13px] text-[var(--cl-muted)]">
                      {ghBusy === "files" || ghBusy === "all" ? (
                        <span className="flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Adding the repo to the chat{allProgress ? ` (${allProgress})` : "…"}</span>
                      ) : attached.length ? (
                        <span className="flex items-center gap-2"><Check className="w-4 h-4 text-emerald-400" /> {attached.length} files from {repo.split("/")[1]} are in the chat. The AI sees all of it.</span>
                      ) : (
                        <span>No text files found in this repository.</span>
                      )}
                    </div>
                  )}
                </>
              )}
              {ghErr && <p className="text-[12.5px] text-red-400">{ghErr}</p>}
            </div>
          )}
        </aside>
      )}
    </div>
  );
}
